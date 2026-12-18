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

  it("signs a started week that has entries", async () => {
    signIn("ada.eze@firm.com", [], "user_sup");
    const today = lagosToday();
    const monday = mondayOf(today);
    let signedWith: readonly unknown[] = [];
    database([], (sql) => {
      if (sql.includes("from public.entries")) {
        return [{ id: "e1", entry_date: monday, description: "Set up the network rack", status: "submitted" }];
      }
      return [];
    }, (sql, values) => {
      if (sql.includes("where p.id = $1 and p.supervisor_user_id = $2")) {
        return { id: "6f1c2a8e-1b2c-4d3e-8f9a-0b1c2d3e4f50", start_date: monday, end_date: today, supervisor_name: "Ada Eze" };
      }
      if (sql.includes("insert into public.weekly_signoffs")) {
        signedWith = values;
        return { week_start: monday };
      }
      return null;
    });
    const response = await post({
      action: "signWeek", placementId: "6f1c2a8e-1b2c-4d3e-8f9a-0b1c2d3e4f50", weekStart: monday, decision: "approved",
    });
    expect(response.status).toBe(200);
    expect(signedWith.slice(1, 6)).toEqual([monday, "approved", "", "user_sup", "Ada Eze"]);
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
