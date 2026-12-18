import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("./database", () => ({ databaseConfigured: vi.fn(), query: vi.fn(), maybeOne: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), clerkClient: vi.fn() }));

import { databaseConfigured, query } from "./database";
import { bucketFor, clientAddress, hit, LIMITS, limited } from "./rate-limit";
import { POST as joinWaitlist } from "../app/api/waitlist/route";

const BUCKET_CHECK = /^[a-z_]+:[0-9a-f]{64}$/; // the same check as public.rate_limits.bucket

describe("rate limits", () => {
  beforeEach(() => { vi.mocked(query).mockReset(); });
  afterEach(() => vi.restoreAllMocks());

  it("hashes keys so no email or address is stored, and keeps limits apart", () => {
    const bucket = bucketFor(LIMITS.supervisionCode, "Ada@Firm.com ");
    expect(bucket).toMatch(BUCKET_CHECK);
    expect(bucket).not.toContain("ada");
    expect(bucket).toBe(bucketFor(LIMITS.supervisionCode, "ada@firm.com"));
    expect(bucket).not.toBe(bucketFor(LIMITS.issueCode, "ada@firm.com"));
    for (const limit of Object.values(LIMITS)) expect(bucketFor(limit, "x")).toMatch(BUCKET_CHECK);
  });

  it("reads the network address Vercel reports", () => {
    const req = (headers: Record<string, string>) => new NextRequest("https://siwit.test/", { headers });
    expect(clientAddress(req({ "x-real-ip": "102.89.1.2", "x-forwarded-for": "9.9.9.9" }))).toBe("102.89.1.2");
    expect(clientAddress(req({ "x-forwarded-for": "102.89.1.2, 10.0.0.1" }))).toBe("102.89.1.2");
    expect(clientAddress(req({}))).toBe("unknown");
  });

  it("allows up to the limit in one window and refuses after it", async () => {
    vi.mocked(query).mockResolvedValueOnce([{ hits: 20, retry_after: 300 }]);
    expect(await hit(LIMITS.supervisionCode, "user_1")).toEqual({ allowed: true, retryAfter: 300 });
    vi.mocked(query).mockResolvedValueOnce([{ hits: 21, retry_after: 299 }]);
    expect(await hit(LIMITS.supervisionCode, "user_1")).toEqual({ allowed: false, retryAfter: 299 });
    const [statement, values] = vi.mocked(query).mock.calls[0];
    expect(statement).toContain("on conflict (bucket, window_start) do update");
    expect(values).toEqual([bucketFor(LIMITS.supervisionCode, "user_1"), 15 * 60]);
  });

  it("lets the action through if the count can't be saved", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(query).mockRejectedValueOnce({ code: "42P01" });
    expect((await hit(LIMITS.waitlist, "1.2.3.4")).allowed).toBe(true);
  });

  it("answers 429 with when to try again", async () => {
    vi.mocked(query).mockResolvedValueOnce([{ hits: 11, retry_after: 1200 }]);
    const response = await limited(LIMITS.issueCode, "user_1");
    expect(response?.status).toBe(429);
    expect(response?.headers.get("Retry-After")).toBe("1200");
    expect(await response?.json()).toMatchObject({ retryAfter: 1200 });
    vi.mocked(query).mockResolvedValueOnce([{ hits: 1, retry_after: 3599 }]);
    expect(await limited(LIMITS.issueCode, "user_1")).toBeNull();
  });

  it("stops a sixth waitlist sign-up from one network within the hour, before saving", async () => {
    vi.mocked(databaseConfigured).mockReturnValue(true);
    vi.mocked(query).mockImplementation(async (statement) =>
      statement.includes("public.rate_limits") ? [{ hits: 6, retry_after: 600 }] : [{ id: "saved" }]);
    const response = await joinWaitlist(new NextRequest("https://siwit.test/api/waitlist", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": "102.89.1.2" },
      body: JSON.stringify({
        choice: "school", consent: true,
        contact: { name: "Ada Okafor", role: "SIWES coordinator", email: "ada.okafor@caritasuni.edu.ng", phone: "0803 123 4567" },
        school: { name: "Caritas University", institutionType: "university", state: "Enugu", city: "Amorji-Nike", studentsPerCohort: "800", siwesStartMonth: "June" },
        business: { name: "Coal City Digital Studio", industry: "Software", state: "Enugu", city: "Enugu", headOfficeAddress: "", branchCount: "2", studentCapacity: "6" },
      }),
    }));
    expect(response.status).toBe(429);
    expect(vi.mocked(query).mock.calls.some(([s]) => s.includes("waitlist_applications"))).toBe(false);
    expect(vi.mocked(query).mock.calls[0][1]?.[0]).toBe(bucketFor(LIMITS.waitlist, "102.89.1.2"));
  });
});
