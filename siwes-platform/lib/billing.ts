import { adminClient } from "./supabase";
import { queryPayment } from "./opay";

export async function refreshPayment(reference: string, institutionId?: string) {
  const db = adminClient();
  let lookup = db.from("payment_attempts").select("id,institution_id,reference,opay_order_no,amount_kobo,currency,status,transfer_bank_name,transfer_account_number,transfer_expires_at,entitlement_ends_at")
    .eq("reference", reference);
  if (institutionId) lookup = lookup.eq("institution_id", institutionId);
  const { data: attempt, error: lookupError } = await lookup.single();
  if (lookupError || !attempt) return null;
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
    const { error } = await db.from("payment_attempts").update({ opay_order_no: payment.orderNo })
      .eq("id", attempt.id).is("opay_order_no", null);
    if (error) throw error;
  }
  if (payment.status === "SUCCESS") {
    const { error } = await db.rpc("settle_opay_payment", {
      payment_reference: reference,
      provider_order_no: payment.orderNo,
    });
    if (error) throw error;
  } else if (payment.status === "FAIL" || payment.status === "CLOSE") {
    const { error } = await db.from("payment_attempts")
      .update({ status: payment.status === "FAIL" ? "failed" : "expired" })
      .eq("id", attempt.id).eq("status", "pending");
    if (error) throw error;
  }
  const { data: updated, error } = await db.from("payment_attempts")
    .select("id,institution_id,reference,opay_order_no,amount_kobo,currency,status,transfer_bank_name,transfer_account_number,transfer_expires_at,entitlement_ends_at")
    .eq("id", attempt.id).single();
  if (error) throw error;
  return updated;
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
  const db = adminClient();
  const periodDays = params.accessPeriodDays ?? 365;
  const currency = params.currency ?? "NGN";

  // Attempt RPC first
  try {
    const { data, error } = await db.rpc("settle_team_payment", {
      p_institution_id: params.institutionId,
      p_amount_kobo: params.amountKobo,
      p_currency: currency,
      p_payment_method: params.paymentMethod,
      p_received_date: params.receivedDate,
      p_receipt_reference: params.receiptReference,
      p_recording_admin_email: params.recordingAdminEmail,
      p_access_period_days: periodDays,
      p_notes: params.notes || null,
    });
    if (!error && data) return data;
  } catch {
    // Fall back to direct queries below
  }

  // Fallback to direct client queries
  const { data: institution, error: instError } = await db.from("institutions")
    .select("id,access_expires_at").eq("id", params.institutionId).single();
  if (instError || !institution) throw new Error("Institution not found");

  const { data: ent } = await db.from("institution_entitlements")
    .select("expires_at").eq("institution_id", params.institutionId).maybeSingle();

  const nowMs = Date.now();
  const currentExpiry = ent?.expires_at ? new Date(ent.expires_at).getTime() :
    (institution.access_expires_at ? new Date(institution.access_expires_at).getTime() : 0);

  const periodStartMs = Math.max(nowMs, currentExpiry > nowMs ? currentExpiry : nowMs);
  const periodEndMs = periodStartMs + periodDays * 24 * 60 * 60 * 1000;
  const periodStart = new Date(periodStartMs).toISOString();
  const periodEnd = new Date(periodEndMs).toISOString();

  const { data: existingReceipt } = await db.from("team_payments")
    .select("id").eq("receipt_reference", params.receiptReference).maybeSingle();
  if (existingReceipt) {
    throw new Error(`Payment receipt reference '${params.receiptReference}' has already been recorded.`);
  }

  const { data: newPayment, error: insertError } = await db.from("team_payments").insert({
    institution_id: params.institutionId,
    amount_kobo: params.amountKobo,
    currency,
    payment_method: params.paymentMethod,
    received_date: params.receivedDate,
    receipt_reference: params.receiptReference,
    recording_admin_email: params.recordingAdminEmail,
    access_period_days: periodDays,
    starts_at: periodStart,
    expires_at: periodEnd,
    notes: params.notes || null,
  }).select("id").single();
  if (insertError || !newPayment) throw insertError || new Error("Could not record payment");

  await db.from("institution_entitlements").upsert({
    institution_id: params.institutionId,
    starts_at: periodStart,
    expires_at: periodEnd,
    updated_at: new Date().toISOString(),
  });

  await db.from("institutions").update({
    access_expires_at: periodEnd,
  }).eq("id", params.institutionId);

  return newPayment.id;
}

export {
  type TeamPaymentRecord,
  recordTeamPayment,
  renewInstitutionEntitlement,
  checkInstitutionEntitlementAccess,
} from "./account-contract";
