import { maybeOne, query } from "./database";
import { queryPayment } from "./opay";

const PAYMENT_FIELDS = `id, institution_id, reference, opay_order_no, amount_kobo, currency,
  status, transfer_bank_name, transfer_account_number, transfer_expires_at, entitlement_ends_at`;

type PaymentAttempt = {
  id: string;
  institution_id: string;
  reference: string;
  opay_order_no: string | null;
  amount_kobo: number;
  currency: string;
  status: "pending" | "paid" | "failed" | "expired";
  transfer_bank_name: string | null;
  transfer_account_number: string | null;
  transfer_expires_at: Date | null;
  entitlement_ends_at: Date | null;
};

export async function refreshPayment(reference: string, institutionId?: string) {
  const attempt = await maybeOne<PaymentAttempt>(`
    select ${PAYMENT_FIELDS} from public.payment_attempts
    where reference = $1 and ($2::uuid is null or institution_id = $2)
  `, [reference, institutionId ?? null]);
  if (!attempt) return null;
  if (attempt.status === "paid") return attempt;

  const payment = await queryPayment(reference);
  if (payment.reference !== attempt.reference || !payment.orderNo ||
      payment.amount?.total !== attempt.amount_kobo || payment.amount?.currency !== attempt.currency) {
    throw new Error("OPay payment details do not match the stored attempt");
  }
  if (attempt.opay_order_no && payment.orderNo !== attempt.opay_order_no) {
    throw new Error("OPay order number does not match the stored attempt");
  }
  if (!attempt.opay_order_no) {
    await query(`
      update public.payment_attempts set opay_order_no = $1
      where id = $2 and opay_order_no is null
    `, [payment.orderNo, attempt.id]);
  }
  if (payment.status === "SUCCESS") {
    await query("select public.settle_opay_payment($1, $2)", [reference, payment.orderNo]);
  } else if (payment.status === "FAIL" || payment.status === "CLOSE") {
    await query(`
      update public.payment_attempts set status = $1 where id = $2 and status = 'pending'
    `, [payment.status === "FAIL" ? "failed" : "expired", attempt.id]);
  }
  return maybeOne<PaymentAttempt>(`
    select ${PAYMENT_FIELDS} from public.payment_attempts where id = $1
  `, [attempt.id]);
}

export async function recordServerTeamPayment(params: {
  institutionId: string;
  amountKobo: number;
  currency?: string;
  paymentMethod: string;
  receivedDate: string;
  receiptReference: string;
  recordingAdminEmail: string;
  accessPeriodDays?: number;
  notes?: string;
}) {
  try {
    const result = await maybeOne<{ id: string }>(
      "select public.settle_team_payment($1, $2, $3, $4, $5, $6, $7, $8, $9) as id",
      [params.institutionId, params.amountKobo, params.currency ?? "NGN", params.paymentMethod,
        params.receivedDate, params.receiptReference, params.recordingAdminEmail,
        params.accessPeriodDays ?? 365, params.notes || null],
    );
    if (!result?.id) throw new Error("Could not record payment");
    return result.id;
  } catch (error) {
    if (typeof error === "object" && error !== null &&
        "code" in error && error.code === "23505" &&
        "constraint" in error && error.constraint === "team_payments_receipt_reference_key") {
      throw new Error(`Payment receipt reference '${params.receiptReference}' has already been recorded.`);
    }
    throw error;
  }
}

export {
  type TeamPaymentRecord,
  recordTeamPayment,
  renewInstitutionEntitlement,
  checkInstitutionEntitlementAccess,
} from "./account-contract";
