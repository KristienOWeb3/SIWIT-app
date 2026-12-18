import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), clerkClient: vi.fn() }));
vi.mock("./database", () => ({ query: vi.fn(), maybeOne: vi.fn() }));

import { auth, clerkClient } from "@clerk/nextjs/server";
import { maybeOne, query } from "./database";
import { GET, POST } from "../app/api/pilot/route";
import { hashSupervisionCode, lagosToday, mondayOf } from "./pilot";

type Row = Record<string, unknown>;
type Handler = (sql: string, values: readonly unknown[]) => Row[] | Row | null | undefined;

const STUDENT = {
  id: "member-1", institution_id: "inst-1", role: "student", active: true,
  full_name: "Chidi Okafor", department: "Computer Science",
};

function signIn(email: string, memberships: Row[] = [], userId = "user_1") {
  vi.mocked(auth).mockResolvedValue({ userId } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(clerkClient).mockResolvedValue({
    users: {
      getUser: vi.fn().mockResolvedValue({
        primaryEmailAddressId: "email-1",
        emailAddresses: [{ id: "email-1", emailAddress: email, verification: { status: "verified" } }],
      }),
    },
  } as unknown as Awaited<ReturnType<typeof clerkClient>>);
  return memberships;
}

/** Answers the caller() lookups, then hands every other statement to the test. */
function database(memberships: Row[], many: Handler = () => [], one: Handler = () => null) {
  vi.mocked(query).mockImplementation(async (sql, values = []) => {
    if (sql.includes("where user_id = $1 and active")) return memberships;
    if (sql.includes("from public.memberships where active and email ~* $1")) {
      return memberships.map(({ role }) => ({ role }));
    }
    return (many(sql, values) as Row[] | undefined) ?? [];
  });
  vi.mocked(maybeOne).mockImplementation(async (sql, values = []) => (one(sql, values) as Row | null | undefined) ?? null);
}

function post(body: unknown) {
  return POST(new NextRequest("https://siwit.test/api/pilot", { method: "POST", body: JSON.stringify(body) }));
}

// A real 1x1 transparent PNG, as the signature pad would send.
const SIGNATURE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const PLACEMENT_ID = "6f1c2a8e-1b2c-4d3e-8f9a-0b1c2d3e4f50";

/** A supervisor with one placement whose current week has an entry waiting. */
function supervisorWithWaitingWeek(onStatement: (sql: string, values: readonly unknown[]) => Row | null = () => null) {
  signIn("ada.eze@firm.com", [], "user_sup");
  const today = lagosToday();
  const monday = mondayOf(today);
  database([], (sql) => sql.includes("from public.entries")
    ? [{ id: "e1", entry_date: monday, description: "Set up the network rack", status: "submitted" }]
    : [], (sql, values) => {
    if (sql.includes("where p.id = $1 and p.supervisor_user_id = $2")) {
      return { id: PLACEMENT_ID, start_date: monday, end_date: today, supervisor_name: "Ada Eze" };
    }
    return onStatement(sql, values);
  });
  return monday;
}

const codeTerms = {
  supervisorEmail: "Ada.Eze@Firm.com",
  supervisorName: "Ada Eze",
  workplaceName: "Firm Ltd",
  workplaceAddress: "12 Okpara Avenue, Enugu",
  periodStart: "2027-01-11",
  periodEnd: "2027-04-30",
};

describe("pilot API", () => {
  beforeEach(() => vi.clearAllMocks());

  it("needs a signed-in person", async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    const response = await GET(new NextRequest("https://siwit.test/api/pilot?view=student"));
    expect(response.status).toBe(401);
  });

  it("lets a student issue a code and stores only its hash", async () => {
    const memberships = signIn("chidi@caritas.edu.ng", [STUDENT]);
    let inserted: readonly unknown[] = [];
    database(memberships, () => [], (sql, values) => {
      if (sql.includes("from public.institutions where id = $1")) return { status: "approved" };
      if (sql.includes("insert into public.supervision_codes")) {
        inserted = values;
        return { expires_at: "2027-01-12 10:00:00+00" };
      }
      return null;
    });
    const response = await post({ action: "issueCode", ...codeTerms });
    expect(response.status).toBe(201);
    const { code, supervisor_email } = await response.json();
    expect(code).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(supervisor_email).toBe("ada.eze@firm.com");
    expect(inserted).not.toContain(code);
    expect(inserted[2]).toBe(await hashSupervisionCode(code));
    expect(inserted[3]).toBe("ada.eze@firm.com");
    expect(vi.mocked(query).mock.calls.some(([sql]) => sql.includes("set status = 'revoked'"))).toBe(true);
  });

  it("refuses codes from someone who isn't a student", async () => {
    const memberships = signIn("lecturer@caritas.edu.ng", [{ ...STUDENT, role: "reviewer" }]);
    database(memberships);
    expect((await post({ action: "issueCode", ...codeTerms })).status).toBe(403);
  });

  it("refuses a code while the school isn't approved", async () => {
    const memberships = signIn("chidi@caritas.edu.ng", [STUDENT]);
    database(memberships, () => [], (sql) => sql.includes("from public.institutions") ? { status: "pending" } : null);
    expect((await post({ action: "issueCode", ...codeTerms })).status).toBe(403);
  });

  it("only shows a code to the supervisor email it was issued for", async () => {
    signIn("someone.else@firm.com");
    let lookedUpEmail: unknown;
    database([], () => [], (sql, values) => {
      if (sql.includes("from public.supervision_codes c")) lookedUpEmail = values[1];
      return null;
    });
    const response = await post({ action: "previewCode", code: "k7qm 3xrp" });
    expect(response.status).toBe(404);
    expect(lookedUpEmail).toBe("someone.else@firm.com");
  });

  it("stops code guessing after 20 tries in 15 minutes, before looking the code up", async () => {
    signIn("ada.eze@firm.com");
    let lookedUp = false;
    database([], (sql) => sql.includes("public.rate_limits") ? [{ hits: 21, retry_after: 540 }] : [], (sql) => {
      if (sql.includes("from public.supervision_codes")) lookedUp = true;
      return null;
    });
    const response = await post({ action: "previewCode", code: "k7qm 3xrp" });
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("540");
    expect(lookedUp).toBe(false);
  });

  it("won't let a student account redeem a supervision code", async () => {
    const memberships = signIn("friend@caritas.edu.ng", [{ ...STUDENT, id: "member-2" }]);
    database(memberships);
    expect((await post({ action: "acceptCode", code: "K7QM-3XRP", fullName: "Friend", confirm: true })).status).toBe(403);
  });

  it("creates the placement when the right supervisor accepts", async () => {
    signIn("ada.eze@firm.com", [], "user_sup");
    let values: readonly unknown[] = [];
    database([], () => [], (sql, args) => {
      if (sql.includes("with code as")) {
        values = args;
        return { id: "placement-1" };
      }
      return null;
    });
    const response = await post({ action: "acceptCode", code: "K7QM3XRP", fullName: "Ada Eze", confirm: true });
    expect(response.status).toBe(201);
    expect(values).toEqual([await hashSupervisionCode("K7QM-3XRP"), "user_sup", "ada.eze@firm.com", "Ada Eze"]);
  });

  it("asks the supervisor to confirm before accepting", async () => {
    signIn("ada.eze@firm.com");
    database([]);
    expect((await post({ action: "acceptCode", code: "K7QM3XRP", fullName: "Ada Eze" })).status).toBe(400);
  });

  it("stops anyone but the assigned supervisor signing a week", async () => {
    signIn("intruder@firm.com", [], "user_other");
    database([], () => [], () => null);
    const response = await post({
      action: "signWeek", placementId: "6f1c2a8e-1b2c-4d3e-8f9a-0b1c2d3e4f50", weekStart: "2027-01-11", decision: "approved",
    });
    expect(response.status).toBe(403);
  });

  it("needs a remark to return a week", async () => {
    signIn("ada.eze@firm.com", [], "user_sup");
    database([]);
    const response = await post({
      action: "signWeek", placementId: "6f1c2a8e-1b2c-4d3e-8f9a-0b1c2d3e4f50", weekStart: "2027-01-11", decision: "returned",
    });
    expect(response.status).toBe(400);
  });

  it("signs a started week with a drawn signature and keeps the image", async () => {
    let savedImage: readonly unknown[] = [];
    let signedWith: readonly unknown[] = [];
    const monday = supervisorWithWaitingWeek((sql, values) => {
      if (sql.includes("insert into public.signatures")) { savedImage = values; return { id: "sig-1" }; }
      if (sql.includes("insert into public.weekly_signoffs")) { signedWith = values; return { week_start: monday }; }
      return null;
    });
    const response = await post({ action: "signWeek", placementId: PLACEMENT_ID, weekStart: monday, decision: "approved", signature: SIGNATURE });
    expect(response.status).toBe(200);
    expect(savedImage).toEqual(["user_sup", SIGNATURE]);
    expect(signedWith.slice(1, 7)).toEqual([monday, "approved", "", "user_sup", "Ada Eze", "sig-1"]);
  });

  it("won't sign a week without a signature", async () => {
    let signed = false;
    const monday = supervisorWithWaitingWeek((sql) => { if (sql.includes("weekly_signoffs")) signed = true; return null; });
    const response = await post({ action: "signWeek", placementId: PLACEMENT_ID, weekStart: monday, decision: "approved" });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("Draw your signature to sign the week.");
    expect(signed).toBe(false);
  });

  it("refuses an image that isn't really a PNG", async () => {
    const monday = supervisorWithWaitingWeek();
    const fake = "data:image/png;base64," + Buffer.from("<svg onload=alert(1)>".repeat(5)).toString("base64");
    const response = await post({ action: "signWeek", placementId: PLACEMENT_ID, weekStart: monday, decision: "approved", signature: fake });
    expect(response.status).toBe(400);
    expect(vi.mocked(maybeOne).mock.calls.some(([sql]) => sql.includes("insert into public.signatures"))).toBe(false);
  });

  it("reuses the supervisor's own saved signature only", async () => {
    let lookedUpFor: readonly unknown[] = [];
    let signedWith: readonly unknown[] = [];
    const monday = supervisorWithWaitingWeek((sql, values) => {
      if (sql.includes("from public.signatures where user_id = $1")) { lookedUpFor = values; return { id: "sig-old" }; }
      if (sql.includes("insert into public.weekly_signoffs")) { signedWith = values; return { week_start: monday }; }
      return null;
    });
    const response = await post({ action: "signWeek", placementId: PLACEMENT_ID, weekStart: monday, decision: "approved", useSavedSignature: true });
    expect(response.status).toBe(200);
    expect(lookedUpFor).toEqual(["user_sup"]);
    expect(signedWith[6]).toBe("sig-old");
  });

  it("returns a week without asking for a signature", async () => {
    let signedWith: readonly unknown[] = [];
    const monday = supervisorWithWaitingWeek((sql, values) => {
      if (sql.includes("insert into public.weekly_signoffs")) { signedWith = values; return { week_start: monday }; }
      return null;
    });
    const response = await post({ action: "signWeek", placementId: PLACEMENT_ID, weekStart: monday, decision: "returned", remark: "Add Tuesday's work" });
    expect(response.status).toBe(200);
    expect(signedWith[6]).toBeNull();
  });

  const printRow = {
    id: PLACEMENT_ID, institution_id: "inst-1", start_date: "2027-01-11", end_date: "2027-01-24",
    student_membership_id: "member-1", supervisor_user_id: "user_sup", supervisor_name: "Ada Eze",
    workplace_name: "Firm Ltd", workplace_address: "12 Okpara Avenue, Enugu",
    student_name: "Chidi Okafor", institution_name: "Caritas University", institution_status: "approved",
  };
  const printView = () => GET(new NextRequest(`https://siwit.test/api/pilot?view=print&placement=${PLACEMENT_ID}`));

  it("prints a logbook for its student with the saved signatures", async () => {
    const memberships = signIn("chidi@caritas.edu.ng", [STUDENT]);
    database(memberships, (sql) => {
      if (sql.includes("from public.entries")) return [{ id: "e1", entry_date: "2027-01-12", description: "Crimped cables", status: "approved" }];
      if (sql.includes("from public.weekly_signoffs")) {
        return [{ week_start: "2027-01-11", decision: "approved", remark: "", signer_name: "Ada Eze", signed_at: "2027-01-17", signature_id: "sig-1" }];
      }
      if (sql.includes("from public.signatures where id = any")) return [{ id: "sig-1", image: SIGNATURE }];
      return [];
    }, (sql) => sql.includes("where p.id = $1") ? printRow : null);
    const response = await printView();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.signatures).toEqual({ "sig-1": SIGNATURE });
    expect(body.placement.weeks[0].signoff.signature_id).toBe("sig-1");
    expect(body.placement).not.toHaveProperty("supervisor_user_id");
    expect(body.placement).not.toHaveProperty("student_membership_id");
  });

  it("lets the school's coordinator print, but not another school's", async () => {
    const coordinator = { ...STUDENT, id: "member-9", role: "institution_admin" };
    signIn("siwes@caritas.edu.ng", [coordinator], "user_coord");
    database([coordinator], () => [], (sql) => sql.includes("where p.id = $1") ? printRow : null);
    expect((await printView()).status).toBe(200);

    const elsewhere = { ...coordinator, institution_id: "inst-2" };
    signIn("siwes@other.edu.ng", [elsewhere], "user_other_coord");
    database([elsewhere], () => [], (sql) => sql.includes("where p.id = $1") ? printRow : null);
    expect((await printView()).status).toBe(404);
  });

  it("hides a logbook from a stranger", async () => {
    signIn("someone@else.com", [], "user_stranger");
    database([], () => [], (sql) => sql.includes("where p.id = $1") ? printRow : null);
    expect((await printView()).status).toBe(404);
  });

  it("keeps students out of weeks their supervisor already signed", async () => {
    const memberships = signIn("chidi@caritas.edu.ng", [STUDENT]);
    database(memberships, (sql) => sql.includes("from public.weekly_signoffs") ? [{ week_start: "2026-01-12" }] : [],
      (sql) => sql.includes("from public.placements")
        ? { id: "p1", start_date: "2026-01-12", end_date: "2026-01-21" } : null);
    const response = await post({
      action: "addEntry", placementId: "6f1c2a8e-1b2c-4d3e-8f9a-0b1c2d3e4f50", entryDate: "2026-01-13",
      description: "Configured the office router",
    });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("Your supervisor has already signed that week.");
  });
});
