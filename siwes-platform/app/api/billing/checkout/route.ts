import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { maybeOne, query } from "../../../../lib/database";
import { caller, fail } from "../../../../lib/server";
import { annualAmountKobo, createBankTransfer } from "../../../../lib/opay";

export async function POST(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user?.membership || user.membership.role !== "institution_admin") {
      return fail("Institution administrator only.", 403);
    }
    const appUrl = process.env.NEXT_PUBLIC_APP_URL;
    const amount = annualAmountKobo();
    if (!appUrl || !/^https?:\/\//.test(appUrl)) return fail("Billing callback is not configured.", 503);
    const institutionId = user.membership.institution_id;
    const institution = await maybeOne<{ status: string }>(
      "select status from public.institutions where id = $1", [institutionId],
    );
    if (!institution || institution.status !== "approved") return fail("Institution approval is pending.", 403);

    const reference = randomUUID();
    await query(`
      insert into public.payment_attempts (institution_id, reference, amount_kobo, currency)
      values ($1, $2, $3, 'NGN')
    `, [institutionId, reference, amount]);
    const callbackUrl = `${appUrl.replace(/\/$/, "")}/api/billing/webhook`;
    const payment = await createBankTransfer(reference, user.email, institutionId, callbackUrl, amount);
    const action = payment.nextAction;
    if (payment.reference !== reference || payment.amount?.total !== amount ||
        payment.amount?.currency !== "NGN" || !payment.orderNo ||
        !["INITIAL", "PENDING"].includes(payment.status) || action?.actionType !== "TRANSFER_ACCOUNT" ||
        !action.transferAccountNumber || !action.transferBankName ||
        !Number.isSafeInteger(Number(action.expiredTimestamp))) {
      throw new Error("OPay returned incomplete bank transfer details");
    }
    const expiresAt = new Date(Number(action.expiredTimestamp) * 1000);
    if (Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
      throw new Error("OPay returned an invalid transfer expiry");
    }
    await query(`
      update public.payment_attempts
      set opay_order_no = $1, transfer_bank_name = $2, transfer_account_number = $3, transfer_expires_at = $4
      where reference = $5 and status = 'pending'
    `, [payment.orderNo, action.transferBankName, action.transferAccountNumber, expiresAt, reference]);
    return NextResponse.json({
      reference, status: "pending", amountKobo: amount, currency: "NGN",
      bankName: action.transferBankName, accountNumber: action.transferAccountNumber,
      expiresAt: expiresAt.toISOString(),
    }, { status: 201 });
  } catch (error) {
    console.error("OPay checkout failed", error);
    return fail("Could not start OPay bank transfer.", 502);
  }
}
