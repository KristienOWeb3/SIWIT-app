import { NextRequest, NextResponse } from "next/server";
import { refreshPayment } from "../../../../lib/billing";
import { type OPayCallback, validCallback } from "../../../../lib/opay";
import { query } from "../../../../lib/database";

export async function POST(req: NextRequest) {
  try {
    const callback = (await req.json()) as OPayCallback;
    if (!validCallback(callback)) return new NextResponse(null, { status: 401 });
    const payment = await refreshPayment(callback.payload.reference);
    if (!payment) return new NextResponse(null, { status: 404 });
    await query(`
      update public.payment_attempts
      set opay_transaction_id = $1, last_callback_at = now()
      where id = $2
    `, [callback.payload.transactionId, payment.id]);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("OPay callback failed", error);
    return NextResponse.json({ error: "Callback processing failed" }, { status: 500 });
  }
}
