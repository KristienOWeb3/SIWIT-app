import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { adminClient } from "../../../../lib/supabase";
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
    const db = adminClient();
    const institutionId = user.membership.institution_id;
    const { data: institution } = await db.from("institutions")
      .select("id,status").eq("id", institutionId).single();
    if (!institution || institution.status !== "approved") return fail("Institution approval is pending.", 403);

    const reference = randomUUID();
    const { error: insertError } = await db.from("payment_attempts").insert({
      institution_id: institutionId, reference, amount_kobo: amount, currency: "NGN",
    });
    if (insertError) throw insertError;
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
    const { error: updateError } = await db.from("payment_attempts").update({
      opay_order_no: payment.orderNo,
      transfer_bank_name: action.transferBankName,
      transfer_account_number: action.transferAccountNumber,
      transfer_expires_at: expiresAt.toISOString(),
    }).eq("reference", reference).eq("status", "pending");
    if (updateError) throw updateError;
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
