import { createHmac, timingSafeEqual } from "node:crypto";

const baseUrl = "https://testapi.opaycheckout.com/api/v1/international";

export type OPayPayment = {
  reference: string;
  orderNo: string;
  status: "INITIAL" | "PENDING" | "SUCCESS" | "FAIL" | "CLOSE";
  amount: { total: number; currency: string };
  nextAction?: {
    actionType: string;
    transferAccountNumber: string;
    transferBankName: string;
    expiredTimestamp: number | string;
  };
};

type OPayResponse = { code: string; data?: OPayPayment };

function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => [key, sorted(item)]));
  }
  return value;
}

function credentials() {
  const merchantId = process.env.OPAY_MERCHANT_ID;
  const privateKey = process.env.OPAY_PRIVATE_KEY;
  if (process.env.OPAY_ENV !== "test" || !merchantId || !privateKey) {
    throw new Error("OPay test credentials are not configured");
  }
  return { merchantId, privateKey };
}

async function request(path: string, payload: object): Promise<OPayPayment> {
  const { merchantId, privateKey } = credentials();
  const body = JSON.stringify(sorted(payload));
  const signature = createHmac("sha512", privateKey).update(body).digest("hex");
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${signature}`,
      MerchantId: merchantId,
    },
    body,
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`OPay request failed: ${response.status}`);
  const result = (await response.json()) as OPayResponse;
  if (result.code !== "00000" || !result.data) throw new Error("OPay rejected the request");
  return result.data;
}

export function annualAmountKobo(): number {
  const amount = Number(process.env.OPAY_ANNUAL_AMOUNT_KOBO);
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error("OPay annual amount is not configured");
  return amount;
}

export function createBankTransfer(reference: string, email: string, institutionId: string, callbackUrl: string, amount: number) {
  return request("/payment/create", {
    amount: { currency: "NGN", total: amount },
    callbackUrl,
    country: "NG",
    payMethod: "BankTransfer",
    product: { name: "SIWIT app institution access", description: "365 days of institution access" },
    reference,
    userInfo: { userEmail: email, userId: institutionId },
  });
}

export function queryPayment(reference: string) {
  return request("/cashier/status", { country: "NG", reference });
}

export type OPayCallback = {
  type: string;
  sha512: string;
  payload: {
    amount: string;
    currency: string;
    reference: string;
    refunded: boolean;
    status: string;
    timestamp: string;
    token?: string | null;
    transactionId: string;
  };
};

export function validCallback(callback: OPayCallback): boolean {
  const key = credentials().privateKey;
  const p = callback?.payload;
  if (callback?.type !== "transaction-status" || !p ||
      typeof p.amount !== "string" || typeof p.currency !== "string" ||
      typeof p.reference !== "string" || typeof p.refunded !== "boolean" ||
      typeof p.status !== "string" || typeof p.timestamp !== "string" ||
      (p.token != null && typeof p.token !== "string") || typeof p.transactionId !== "string" ||
      !/^[a-f0-9]{128}$/i.test(callback.sha512 ?? "")) return false;
  const signed = `{Amount:"${p.amount}",Currency:"${p.currency}",Reference:"${p.reference}",Refunded:${p.refunded ? "t" : "f"},Status:"${p.status}",Timestamp:"${p.timestamp}",Token:"${p.token ?? ""}",TransactionID:"${p.transactionId}"}`;
  const expected = createHmac("sha3-512", key).update(signed).digest();
  return timingSafeEqual(Buffer.from(callback.sha512, "hex"), expected);
}
