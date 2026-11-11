import { NextRequest, NextResponse } from "next/server";
import { refreshPayment } from "../../../../lib/billing";
import { type OPayCallback, validCallback } from "../../../../lib/opay";
import { adminClient } from "../../../../lib/supabase";

export async function POST(req: NextRequest) {
  try {
    const callback = (await req.json()) as OPayCallback;
    if (!validCallback(callback)) return new NextResponse(null, { status: 401 });
    const payment = await refreshPayment(callback.payload.reference);
    if (!payment) return new NextResponse(null, { status: 404 });
    const { error } = await adminClient().from("payment_attempts").update({
      opay_transaction_id: callback.payload.transactionId,
      last_callback_at: new Date().toISOString(),
    }).eq("id", payment.id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("OPay callback failed", error);
    return NextResponse.json({ error: "Callback processing failed" }, { status: 500 });
  }
}
