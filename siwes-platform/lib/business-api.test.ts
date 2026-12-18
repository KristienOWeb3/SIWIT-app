import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), clerkClient: vi.fn() }));
vi.mock("./database", () => ({ query: vi.fn(), maybeOne: vi.fn() }));

import { auth, clerkClient } from "@clerk/nextjs/server";
import { maybeOne, query } from "./database";
import { GET, POST } from "../app/api/business/route";

type Row = Record<string, unknown>;
type Handler = (sql: string, values: readonly unknown[]) => Row[] | Row | null | undefined;

const BUSINESS_ID = "6f1c2a8e-1b2c-4d3e-8f9a-0b1c2d3e4f50";
const SITE_ID = "7a2d3b9f-2c3d-4e4f-9a0b-1c2d3e4f5061";
const FORM = {
  name: "Firm Ltd", cacNumber: "RC 1234567", address: "12 Okpara Avenue, Enugu", phone: "+234 803 000 0000",
  sites: [{ name: "Head office", address: "12 Okpara Avenue, Enugu" }],
};
const MINE = { id: BUSINESS_ID, name: "Firm Ltd", cac_number: "RC1234567", status: "pending" };

function signIn(email: string, userId = "user_owner") {
  vi.mocked(auth).mockResolvedValue({ userId } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(clerkClient).mockResolvedValue({
    users: { getUser: vi.fn().mockResolvedValue({
      primaryEmailAddressId: "email-1",
      emailAddresses: [{ id: "email-1", emailAddress: email, verification: { status: "verified" } }],
    }) },
  } as unknown as Awaited<ReturnType<typeof clerkClient>>);
}

function database(memberships: Row[], many: Handler = () => [], one: Handler = () => null) {
  vi.mocked(query).mockImplementation(async (sql, values = []) => {
    if (sql.includes("where user_id = $1 and active")) return memberships;
    if (sql.includes("from public.memberships where active and email ~* $1")) return memberships.map(({ role }) => ({ role }));
    return (many(sql, values) as Row[] | undefined) ?? [];
  });
  vi.mocked(maybeOne).mockImplementation(async (sql, values = []) => (one(sql, values) as Row | null | undefined) ?? null);
}

const post = (body: unknown) => POST(new NextRequest("https://siwit.test/api/business", { method: "POST", body: JSON.stringify(body) }));
const calls = (fragment: string) => [...vi.mocked(query).mock.calls, ...vi.mocked(maybeOne).mock.calls].filter(([sql]) => sql.includes(fragment));

describe("business API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "admin@siwit.test");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("registers a business with its sites in one statement and records it", async () => {
    signIn("owner@firm.com");
    let inserted: readonly unknown[] = [];
    database([], () => [], (sql, values) => {
      if (sql.includes("insert into public.businesses")) { inserted = values; return { id: BUSINESS_ID }; }
      return null;
    });
    const response = await post({ action: "register", ...FORM });
    expect(response.status).toBe(201);
    expect(inserted.slice(0, 6)).toEqual(["Firm Ltd", "RC1234567", "12 Okpara Avenue, Enugu", "+234 803 000 0000", "user_owner", "owner@firm.com"]);
    expect(JSON.parse(String(inserted[6]))).toEqual(FORM.sites);
    expect(calls("insert into public.audit_events")[0][1]?.[3]).toBe("business.registered");
  });

  it("explains a CAC number that's already taken", async () => {
    signIn("owner@firm.com");
    database([], () => [], (sql) => {
      if (sql.includes("insert into public.businesses")) throw Object.assign(new Error("dup"), { code: "23505", constraint: "businesses_cac_number_key" });
      return null;
    });
    const response = await post({ action: "register", ...FORM });
    expect(response.status).toBe(409);
    expect((await response.json()).error).toMatch(/CAC number is already on SIWIT/);
  });

  it("won't let a student or the placement desk own a business", async () => {
    signIn("chidi@caritas.edu.ng", "user_student");
    database([{ id: "m1", institution_id: "i1", role: "student", active: true }]);
    expect((await post({ action: "register", ...FORM })).status).toBe(403);
    signIn("admin@siwit.test", "user_admin");
    database([]);
    expect((await post({ action: "register", ...FORM })).status).toBe(403);
    expect(calls("insert into public.businesses")).toHaveLength(0);
  });

  it("adds a supervisor only to a site of the owner's own business", async () => {
    signIn("owner@firm.com");
    let added: readonly unknown[] = [];
    database([], () => [], (sql, values) => {
      if (sql.includes("from public.businesses where owner_user_id = $1")) return MINE;
      if (sql.includes("insert into public.business_supervisors")) { added = values; return { id: "sup-1" }; }
      return null;
    });
    const response = await post({ action: "addSupervisor", siteId: SITE_ID, email: " Ada.Eze@Firm.com ", fullName: "Ada Eze" });
    expect(response.status).toBe(201);
    expect(added.slice(0, 4)).toEqual([BUSINESS_ID, SITE_ID, "ada.eze@firm.com", "Ada Eze"]);
    expect(calls("insert into public.business_supervisors")[0][0]).toContain("s.business_id = $1");
  });

  it("stops someone without a business from changing one", async () => {
    signIn("stranger@else.com", "user_x");
    database([]);
    expect((await post({ action: "addSite", name: "Yard", address: "4 Market Road, Aba" })).status).toBe(404);
  });

  it("lets only the placement desk verify, and needs a reason to reject", async () => {
    signIn("owner@firm.com");
    database([], () => [], (sql) => sql.includes("from public.businesses where owner_user_id") ? MINE : null);
    expect((await post({ action: "verifyBusiness", businessId: BUSINESS_ID })).status).toBe(403);

    signIn("admin@siwit.test", "user_admin");
    let reviewed: readonly unknown[] = [];
    database([], () => [], (sql, values) => {
      if (sql.includes("update public.businesses")) { reviewed = values; return { id: BUSINESS_ID, name: "Firm Ltd", cac_number: "RC1234567" }; }
      return null;
    });
    expect((await post({ action: "rejectBusiness", businessId: BUSINESS_ID })).status).toBe(400);
    expect((await post({ action: "verifyBusiness", businessId: BUSINESS_ID, note: "CAC search matches; called 2027-01-05" })).status).toBe(200);
    expect(reviewed.slice(0, 2)).toEqual([BUSINESS_ID, "verified"]);
    expect(calls("insert into public.audit_events").at(-1)?.[1]?.[3]).toBe("business.verified");
  });

  it("shows the review list to the placement desk only", async () => {
    signIn("owner@firm.com");
    database([]);
    expect((await GET(new NextRequest("https://siwit.test/api/business?view=admin"))).status).toBe(403);
    signIn("admin@siwit.test", "user_admin");
    database([], (sql) => sql.includes("from public.businesses b") ? [{ ...MINE, sites: 1, supervisors: 0 }] : sql.includes("from public.business_sites") ? [{ business_id: BUSINESS_ID, name: "Head office", address: "12 Okpara Avenue, Enugu" }] : []);
    const response = await GET(new NextRequest("https://siwit.test/api/business?view=admin"));
    expect(response.status).toBe(200);
    expect((await response.json()).businesses[0].siteList).toHaveLength(1);
  });
});
