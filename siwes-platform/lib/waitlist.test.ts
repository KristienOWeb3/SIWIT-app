import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  buildWaitlistEntries,
  fromWaitlistRow,
  isDuplicateEntry,
  isOfficialEmailDomain,
  normalisePhone,
  toWaitlistRow,
  validateWaitlist,
  type WaitlistInput,
} from "./waitlist";

vi.mock("./database", () => ({ databaseConfigured: vi.fn(), query: vi.fn(), maybeOne: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), clerkClient: vi.fn() }));
import { databaseConfigured, maybeOne, query } from "./database";
import { auth, clerkClient } from "@clerk/nextjs/server";

function signedInAs(email: string | null, verified = true) {
  vi.mocked(auth).mockResolvedValue({ userId: email ? "user_test" : null } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(clerkClient).mockResolvedValue({
    users: {
      getUser: vi.fn().mockResolvedValue({
        primaryEmailAddressId: "email-1",
        emailAddresses: email ? [{ id: "email-1", emailAddress: email, verification: { status: verified ? "verified" : "unverified" } }] : [],
      }),
    },
  } as unknown as Awaited<ReturnType<typeof clerkClient>>);
}
import { POST, GET, PATCH } from "../app/api/waitlist/route";

const contact = { name: "Ada Okafor", role: "SIWES coordinator", email: "ada.okafor@caritasuni.edu.ng", phone: "0803 123 4567" };
const school = { name: "Caritas University", institutionType: "university", state: "Enugu", city: "Amorji-Nike", studentsPerCohort: "800", siwesStartMonth: "June" };
const business = { name: "Coal City Digital Studio", industry: "Software", state: "Enugu", city: "Enugu", headOfficeAddress: "", branchCount: "2", studentCapacity: "6" };

function input(overrides: Partial<WaitlistInput> = {}): WaitlistInput {
  return { choice: "school", contact, school, business, consent: true, ...overrides };
}

describe("normalisePhone", () => {
  it("turns Nigerian local numbers into +234 form", () => {
    expect(normalisePhone("0803 123 4567")).toBe("+2348031234567");
    expect(normalisePhone("234-703-123-4567")).toBe("+2347031234567");
    expect(normalisePhone("+2349011234567")).toBe("+2349011234567");
  });
  it("accepts other countries only with a + code", () => {
    expect(normalisePhone("+447911123456")).toBe("+447911123456");
    expect(normalisePhone("7911123456")).toBeNull();
  });
  it("rejects malformed Nigerian numbers", () => {
    expect(normalisePhone("0803123456")).toBeNull();
    expect(normalisePhone("0603 123 4567")).toBeNull();
    expect(normalisePhone("+234803123456")).toBeNull();
  });
});

describe("validateWaitlist", () => {
  it("accepts a complete school entry and ignores business fields", () => {
    const r = validateWaitlist(input({ business: {} }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.school?.studentsPerCohort).toBe(800);
      expect(r.business).toBeUndefined();
      expect(r.contact.phone).toBe("+2348031234567");
    }
  });

  it("accepts a business without a head office address", () => {
    const r = validateWaitlist(input({ choice: "business", school: {} }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.business?.branchCount).toBe(2);
  });

  it("requires both sections for 'both'", () => {
    const r = validateWaitlist(input({ choice: "both", business: {} }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors["business.name"]).toBeTruthy();
      expect(r.errors["school.name"]).toBeUndefined();
    }
  });

  it("reports every missing field at once", () => {
    const r = validateWaitlist({ choice: "school", contact: {}, school: {}, consent: false });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.errors)).toEqual(expect.arrayContaining([
        "contact.name", "contact.role", "contact.email", "contact.phone",
        "school.name", "school.institutionType", "school.state", "school.city",
        "school.studentsPerCohort", "school.siwesStartMonth", "consent",
      ]));
    }
  });

  it("rejects unknown states, types and months", () => {
    const r = validateWaitlist(input({ school: { ...school, state: "Lagos State", institutionType: "academy", siwesStartMonth: "Jun" } }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["school.institutionType", "school.siwesStartMonth", "school.state"]);
  });

  it("requires consent and a choice", () => {
    expect(validateWaitlist(input({ consent: "yes" })).ok).toBe(false);
    const r = validateWaitlist(input({ choice: "student" }));
    expect(!r.ok && r.errors.choice).toBeTruthy();
  });

  it("flags the honeypot as spam", () => {
    const r = validateWaitlist(input({ website: "http://spam.example" }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.spam).toBe(true);
  });

  it("trims and limits free text", () => {
    const r = validateWaitlist(input({ contact: { ...contact, name: "  Ada   Okafor  " }, notes: "x".repeat(2000) }));
    expect(r.ok && r.contact.name).toBe("Ada Okafor");
    expect(r.ok && r.notes.length).toBe(1000);
  });
});

describe("waitlist entries", () => {
  it("splits 'both' into two entries sharing a submission id", () => {
    const r = validateWaitlist(input({ choice: "both" }));
    if (!r.ok) throw new Error("expected valid");
    let n = 0;
    const entries = buildWaitlistEntries(r, "sub-1", () => `id-${++n}`);
    expect(entries.map((e) => [e.kind, e.organisationName, e.submissionId])).toEqual([
      ["school", "Caritas University", "sub-1"],
      ["business", "Coal City Digital Studio", "sub-1"],
    ]);
    expect(entries.every((e) => e.status === "pending")).toBe(true);
  });

  it("marks webmail addresses as not official", () => {
    expect(isOfficialEmailDomain("ada@caritasuni.edu.ng")).toBe(true);
    expect(isOfficialEmailDomain("ada@gmail.com")).toBe(false);
  });

  it("round-trips through the database row shape", () => {
    const r = validateWaitlist(input());
    if (!r.ok) throw new Error("expected valid");
    const [entry] = buildWaitlistEntries(r, "sub-1", () => "id-1");
    expect(fromWaitlistRow(toWaitlistRow(entry))).toEqual(entry);
  });

  it("detects duplicates by kind, organisation name and email", () => {
    const r = validateWaitlist(input());
    if (!r.ok) throw new Error("expected valid");
    const [a] = buildWaitlistEntries(r, "s1", () => "1");
    const b = { ...a, id: "2", organisationName: "CARITAS UNIVERSITY" };
    expect(isDuplicateEntry([a], b)).toBe(true);
    expect(isDuplicateEntry([a], { ...b, kind: "business" })).toBe(false);
  });
});

function post(body: unknown) {
  return new NextRequest("http://localhost/api/waitlist", {
    method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" },
  });
}

describe("/api/waitlist", () => {
  const insert = vi.mocked(query);
  // The limit on sign-ups per network counts first; these tests look at the save itself.
  const saves = () => insert.mock.calls.filter(([statement]) => statement.includes("public.waitlist_applications"));

  beforeEach(() => {
    vi.mocked(databaseConfigured).mockReturnValue(true);
    insert.mockReset();
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it("saves one row for a school", async () => {
    insert.mockResolvedValue([{ id: "saved" }]);
    const res = await POST(post(input()));
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ ok: true, entries: 1, alreadyListed: 0 });
    const [statement, values] = saves()[0];
    expect(statement).toContain("insert into public.waitlist_applications");
    expect(JSON.parse(String(values?.[0]))).toEqual([
      expect.objectContaining({
        kind: "school", organisation_name: "Caritas University", contact_phone: "+2348031234567",
        official_email_domain: true, status: "pending",
      }),
    ]);
  });

  it("inserts both entries in one statement and reports a duplicate", async () => {
    insert.mockResolvedValue([{ id: "new" }]);
    const res = await POST(post(input({ choice: "both" })));
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ entries: 1, alreadyListed: 1 });
    expect(saves()).toHaveLength(1);
    const [statement, values] = saves()[0];
    expect(statement).toContain("on conflict (kind, lower(organisation_name), contact_email) do nothing");
    const [first, second] = JSON.parse(String(values?.[0]));
    expect([first.kind, second.kind]).toEqual(["school", "business"]);
    expect(first.submission_id).toBe(second.submission_id);
  });

  it("returns field errors without touching the database", async () => {
    const res = await POST(post(input({ contact: { ...contact, phone: "123" } })));
    expect(res.status).toBe(400);
    expect((await res.json()).fields["contact.phone"]).toBeTruthy();
    expect(insert).not.toHaveBeenCalled();
  });

  it("silently drops honeypot submissions", async () => {
    const res = await POST(post(input({ website: "spam" })));
    expect(res.status).toBe(201);
    expect(insert).not.toHaveBeenCalled();
  });

  it("tells the page to use demo storage when the database is not configured", async () => {
    vi.mocked(databaseConfigured).mockReturnValue(false);
    const res = await POST(post(input()));
    expect(res.status).toBe(503);
    expect((await res.json()).demo).toBe(true);
  });

  it("returns 500 on unexpected database errors", async () => {
    insert.mockRejectedValue({ code: "42P01", message: "missing table" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await POST(post(input()))).status).toBe(500);
  });

  it("keeps the list and status updates for platform admins only", async () => {
    signedInAs(null);
    const get = await GET(new NextRequest("http://localhost/api/waitlist"));
    expect(get.status).toBe(403);
    const patch = await PATCH(new NextRequest("http://localhost/api/waitlist", { method: "PATCH", body: "{}" }));
    expect(patch.status).toBe(403);
  });

  it("refuses a signed-in non-admin and an unverified admin email", async () => {
    insert.mockResolvedValue([]);
    signedInAs("someone@example.com");
    expect((await GET(new NextRequest("http://localhost/api/waitlist"))).status).toBe(403);
    signedInAs("admin@siwit.test", false);
    expect((await GET(new NextRequest("http://localhost/api/waitlist"))).status).toBe(403);
  });

  it("lists entries and updates status for a verified platform admin", async () => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "desk@siwit.example");
    signedInAs("desk@siwit.example");
    const row = toWaitlistRow(buildWaitlistEntries(validateWaitlist(input()) as never, "sub-1", () => "entry-1")[0]);
    insert.mockImplementation(async (sql: string) => (sql.includes("select to_jsonb(entry)") ? [{ entry: row }] : []));
    const get = await GET(new NextRequest("http://localhost/api/waitlist"));
    expect(get.status).toBe(200);
    expect((await get.json()).entries).toHaveLength(1);

    vi.mocked(maybeOne).mockResolvedValue({ entry: { ...row, status: "contacted" } });
    const patch = await PATCH(new NextRequest("http://localhost/api/waitlist", {
      method: "PATCH",
      body: JSON.stringify({ id: "3f1c9a52-6d0e-4b8a-9c1d-2e5f7a8b9c0d", status: "contacted" }),
    }));
    expect(patch.status).toBe(200);
    expect((await patch.json()).entry.status).toBe("contacted");
    vi.unstubAllEnvs();
  });
});
