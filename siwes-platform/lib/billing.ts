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
