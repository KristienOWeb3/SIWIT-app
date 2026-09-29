import { createHmac } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBankTransfer, queryPayment, validCallback, type OPayCallback } from "./opay";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function configure() {
  vi.stubEnv("OPAY_ENV", "test");
  vi.stubEnv("OPAY_MERCHANT_ID", "merchant-123");
  vi.stubEnv("OPAY_PRIVATE_KEY", "private-test-key");
}

describe("OPay requests", () => {
  it("signs the exact sorted JSON sent to bank-transfer creation", async () => {
    configure();
    const fetchMock = vi.fn(async (_url: string, options: RequestInit) => {
      const body = String(options.body);
      expect(JSON.parse(body)).toMatchObject({ payMethod: "BankTransfer", reference: "ref-1" });
      expect(options.headers).toMatchObject({
        MerchantId: "merchant-123",
        Authorization: `Bearer ${createHmac("sha512", "private-test-key").update(body).digest("hex")}`,
      });
      return new Response(JSON.stringify({ code: "00000", data: {
        reference: "ref-1", orderNo: "order-1", status: "PENDING",
        amount: { total: 250000, currency: "NGN" },
        nextAction: { actionType: "TRANSFER_ACCOUNT", transferAccountNumber: "1234567890",
          transferBankName: "TEST BANK", expiredTimestamp: 1999999999 },
      } }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const result = await createBankTransfer("ref-1", "test@example.com", "institution-1", "https://example.com/api/billing/webhook", 250000);
    expect(result.nextAction?.transferAccountNumber).toBe("1234567890");
    expect(fetchMock.mock.calls[0][0]).toContain("testapi.opaycheckout.com");
  });

  it("queries payment status by reference", async () => {
    configure();
    vi.stubGlobal("fetch", vi.fn(async (_url: string, options: RequestInit) => {
      expect(JSON.parse(String(options.body))).toEqual({ country: "NG", reference: "ref-1" });
      return new Response(JSON.stringify({ code: "00000", data: {
        reference: "ref-1", orderNo: "order-1", status: "SUCCESS",
        amount: { total: 250000, currency: "NGN" },
      } }), { status: 200 });
    }));
    expect((await queryPayment("ref-1")).status).toBe("SUCCESS");
  });
});

describe("OPay callback", () => {
  it("accepts a valid signature and rejects modified payment details", () => {
    configure();
    const callback: OPayCallback = { type: "transaction-status", sha512: "", payload: {
      amount: "250000", currency: "NGN", reference: "ref-1", refunded: false,
      status: "SUCCESS", timestamp: "2026-09-28T12:00:00Z", token: "token-1",
      transactionId: "transaction-1",
    } };
    const signed = '{Amount:"250000",Currency:"NGN",Reference:"ref-1",Refunded:f,Status:"SUCCESS",Timestamp:"2026-09-28T12:00:00Z",Token:"token-1",TransactionID:"transaction-1"}';
    callback.sha512 = createHmac("sha3-512", "private-test-key").update(signed).digest("hex");
    expect(validCallback(callback)).toBe(true);
    callback.payload.amount = "1";
    expect(validCallback(callback)).toBe(false);
  });
});
