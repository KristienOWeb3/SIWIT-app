import { NextRequest, NextResponse } from "next/server";
import { refreshPayment } from "../../../../lib/billing";
import { caller, fail } from "../../../../lib/server";

export async function GET(req: NextRequest) {
  const user = await caller(req);
  if (!user?.membership || user.membership.role !== "institution_admin") {
    return fail("Institution administrator only.", 403);
  }
  const reference = req.nextUrl.searchParams.get("reference") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(reference)) return fail("Invalid payment reference.");
  try {
    const payment = await refreshPayment(reference, user.membership.institution_id);
    if (!payment) return fail("Payment not found.", 404);
    return NextResponse.json({
      reference: payment.reference, status: payment.status,
      amountKobo: payment.amount_kobo, currency: payment.currency,
      bankName: payment.transfer_bank_name, accountNumber: payment.transfer_account_number,
      expiresAt: payment.transfer_expires_at,
      accessExpiresAt: payment.entitlement_ends_at,
    });
  } catch (error) {
    console.error("OPay status check failed", error);
    return fail("Could not verify payment status.", 502);
  }
}
