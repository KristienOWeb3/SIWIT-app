import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), clerkClient: vi.fn() }));
vi.mock("./database", () => ({ query: vi.fn(), maybeOne: vi.fn() }));

import { auth, clerkClient } from "@clerk/nextjs/server";
import { maybeOne, query } from "./database";
import { GET, POST } from "../app/api/school/route";
import { lagosToday, mondayOf } from "./pilot";

type Row = Record<string, unknown>;
type Handler = (sql: string, values: readonly unknown[]) => Row[] | Row | null | undefined;

const SCHOOL_ID = "inst-1";
const COORDINATOR = { id: "member-admin", institution_id: SCHOOL_ID, role: "institution_admin", active: true, full_name: "Mrs Obi" };
const APPROVED = { id: SCHOOL_ID, name: "Caritas University", domain: "caritasuni.edu.ng", status: "approved" };
const SCHOOL_UUID = "6f1c2a8e-1b2c-4d3e-8f9a-0b1c2d3e4f50";

function signIn(email: string, userId = "user_1") {
  vi.mocked(auth).mockResolvedValue({ userId } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(clerkClient).mockResolvedValue({
    users: {
      getUser: vi.fn().mockResolvedValue({
        primaryEmailAddressId: "email-1",
        emailAddresses: [{ id: "email-1", emailAddress: email, verification: { status: "verified" } }],
      }),
    },
  } as unknown as Awaited<ReturnType<typeof clerkClient>>);
}

/** Answers the caller() lookups, then hands every other statement to the test. */
function database(memberships: Row[], many: Handler = () => [], one: Handler = () => null) {
  vi.mocked(query).mockImplementation(async (sql, values = []) => {
    if (sql.includes("where user_id = $1 and active")) return memberships;
    if (sql.includes("from public.memberships where active and email ~* $1")) return memberships.map(({ role }) => ({ role }));
    return (many(sql, values) as Row[] | undefined) ?? [];
  });
  vi.mocked(maybeOne).mockImplementation(async (sql, values = []) => (one(sql, values) as Row | null | undefined) ?? null);
}

const schoolLookup: Handler = (sql) => sql.includes("from public.institutions where id = $1") ? APPROVED : null;

function post(body: unknown) {
  return POST(new NextRequest("https://siwit.test/api/school", { method: "POST", body: JSON.stringify(body) }));
}

function get(view: string) {
  return GET(new NextRequest(`https://siwit.test/api/school?view=${view}`));
}

function sqlCalls(fragment: string) {
  return vi.mocked(query).mock.calls.filter(([sql]) => sql.includes(fragment));
}

const CSV = [
  "Email,Full name,Matric number,Department,Session",
  "ada@caritasuni.edu.ng,Ada Obi,CS/1,Computer Science,2026/2027",
  "ben@caritasuni.edu.ng,Ben Eze,CS/2,Computer Science,2026/2027",
  "boss@firm.com,Boss Man,CS/3,Computer Science,2026/2027",
  "nope,No Email,CS/4,Computer Science,2026/2027",
  "dupe@caritasuni.edu.ng,Dupe Matric,CS/9,Computer Science,2026/2027",
].join("\n");

describe("school API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Platform admins come only from PLATFORM_ADMIN_EMAILS; there is no built-in address.
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "admin@siwit.test");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("needs a signed-in person", async () => {
    vi.mocked(auth).mockResolvedValue({ userId: null } as Awaited<ReturnType<typeof auth>>);
    expect((await get("overview")).status).toBe(401);
  });

  it("keeps students and supervisors out of the school view", async () => {
    signIn("chidi@caritasuni.edu.ng");
    database([{ ...COORDINATOR, role: "student" }]);
    expect((await get("overview")).status).toBe(403);
    signIn("ada.eze@firm.com");
    database([]);
    expect((await get("overview")).status).toBe(403);
  });

  it("shows a pending school without any students", async () => {
    signIn("siwes@caritasuni.edu.ng");
    database([COORDINATOR], () => [], (sql) => sql.includes("from public.institutions") ? { ...APPROVED, status: "pending" } : null);
    const response = await get("overview");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ institution: { status: "pending" }, students: [], counts: null });
    expect(sqlCalls("from public.placements")).toHaveLength(0);
  });

  it("shows every student's weeks to the coordinator, read-only", async () => {
    signIn("siwes@caritasuni.edu.ng");
    const today = lagosToday();
    const thisMonday = mondayOf(today);
    const start = `${Number(thisMonday.slice(0, 4)) - 1}${thisMonday.slice(4)}`;
    database([COORDINATOR], (sql) => {
      if (sql.includes("from public.memberships") && sql.includes("role = 'student'")) {
        return [
          { id: "s1", email: "ada@caritasuni.edu.ng", full_name: "Ada Obi", claim_status: "claimed", active: true },
          { id: "s2", email: "ben@caritasuni.edu.ng", full_name: "Ben Eze", claim_status: "eligible", active: true },
        ];
      }
      if (sql.includes("from public.placements p")) {
        return [{ id: "p1", student_membership_id: "s1", start_date: mondayOf(start), end_date: today, supervisor_name: "Ada Eze", workplace_name: "Firm", workplace_address: "Enugu" }];
      }
      if (sql.includes("from public.entries")) return [{ id: "e1", placement_id: "p1", entry_date: mondayOf(start), description: "Set up the rack", status: "approved" }];
      if (sql.includes("from public.weekly_signoffs")) return [{ placement_id: "p1", week_start: mondayOf(start), decision: "approved", remark: "", signer_name: "Ada Eze", signed_at: start }];
      return [];
    }, schoolLookup);
    const response = await get("overview");
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.counts).toEqual({ students: 2, signedIn: 1, withSupervisor: 1, needsAttention: 1 });
    const [ada, ben] = body.students;
    expect(ada.status).toBe("needs_attention");
    expect(ada.placements[0].summary.signed).toBe(1);
    expect(ada.placements[0].summary.missing).toBeGreaterThan(40);
    expect(ben.status).toBe("not_signed_in");
    // Entries and sign-offs are read for all of the school's placements in one query each.
    expect(sqlCalls("from public.entries")).toHaveLength(1);
    expect(sqlCalls("from public.entries")[0][1]).toEqual([["p1"]]);
  });

  it("gives the coordinator a cohort report and a CSV, and records the download", async () => {
    signIn("siwes@caritasuni.edu.ng");
    database([COORDINATOR], (sql) => {
      if (sql.includes("from public.memberships") && sql.includes("role = 'student'")) {
        return [{ id: "s2", email: "ben@caritasuni.edu.ng", full_name: "Ben Eze", department: "Law", session: "2026/2027", claim_status: "eligible", active: true }];
      }
      return [];
    }, schoolLookup);
    const report = await get("report");
    expect(report.status).toBe(200);
    const body = await report.json();
    expect(body.cohorts).toMatchObject([{ session: "2026/2027", department: "Law", students: 1, signedIn: 0, atRisk: 1 }]);
    expect(body.atRisk).toEqual([{ id: "s2", full_name: "Ben Eze", email: "ben@caritasuni.edu.ng", department: "Law", reasons: ["Hasn't signed in to SIWIT"] }]);

    const csv = await get("report&format=csv");
    expect(csv.status).toBe(200);
    expect(csv.headers.get("content-type")).toBe("text/csv; charset=utf-8");
    expect(csv.headers.get("content-disposition")).toMatch(/^attachment; filename="siwit-caritas-university-report-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(await csv.text()).toContain("Ben Eze,ben@caritasuni.edu.ng");
    const audit = sqlCalls("insert into public.audit_events");
    expect(audit).toHaveLength(1);
    expect(audit[0][1]?.[3]).toBe("report.downloaded");
  });

  it("keeps reports to staff of an approved school", async () => {
    signIn("chidi@caritasuni.edu.ng");
    database([{ ...COORDINATOR, role: "student" }], () => [], schoolLookup);
    expect((await get("report&format=csv")).status).toBe(403);
    signIn("siwes@caritasuni.edu.ng");
    database([COORDINATOR], () => [], (sql) => sql.includes("from public.institutions where id = $1") ? { ...APPROVED, status: "pending" } : null);
    expect((await get("report")).status).toBe(403);
  });

  it("checks a roster file without adding anyone on a dry run", async () => {
    signIn("siwes@caritasuni.edu.ng");
    database([COORDINATOR], (sql) => {
      if (sql.includes("where institution_id = $1 and lower(btrim(email)) = any")) return [{ email: "ben@caritasuni.edu.ng" }];
      if (sql.includes("role <> 'student'")) return [{ email: "boss@firm.com" }];
      if (sql.includes("upper(student_number) = any")) return [{ key: "2026/2027|CS/9" }];
      return [];
    }, schoolLookup);
    const response = await post({ action: "importRoster", csv: CSV, dryRun: true });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ready).toBe(1);
    expect(body.added).toBe(0);
    expect(body.errors).toEqual([{ row: 5, message: "Enter a valid student email." }]);
    expect(body.skipped.map((s: { email: string }) => s.email)).toEqual(["ben@caritasuni.edu.ng", "boss@firm.com", "dupe@caritasuni.edu.ng"]);
    expect(sqlCalls("insert into public.memberships")).toHaveLength(0);
  });

  it("adds only the rows that passed, in one statement, and records who did it", async () => {
    signIn("siwes@caritasuni.edu.ng", "user_coord");
    database([COORDINATOR], (sql, values) => {
      if (sql.includes("insert into public.memberships")) {
        return (values[1] as string[]).map((email, i) => ({ id: `new-${i}`, email }));
      }
      return [];
    }, schoolLookup);
    const response = await post({ action: "importRoster", csv: CSV });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ added: 4, ready: 4 });
    const [insert] = sqlCalls("insert into public.memberships");
    expect(insert[1]?.[0]).toBe(SCHOOL_ID);
    expect(insert[1]?.[1]).toEqual(["ada@caritasuni.edu.ng", "ben@caritasuni.edu.ng", "boss@firm.com", "dupe@caritasuni.edu.ng"]);
    const [audit] = sqlCalls("insert into public.audit_events");
    expect(audit[1]?.slice(0, 4)).toEqual(["user_coord", "siwes@caritasuni.edu.ng", SCHOOL_ID, "roster.imported"]);
  });

  it("won't put a platform admin's email on a roster", async () => {
    signIn("siwes@caritasuni.edu.ng");
    database([COORDINATOR], () => [], schoolLookup);
    const response = await post({
      action: "addStudent", email: "admin@siwit.test", fullName: "Not A Student", matricNumber: "X/1", department: "Law", session: "2026/2027",
    });
    expect(response.status).toBe(409);
    expect(sqlCalls("insert into public.memberships")).toHaveLength(0);
  });

  it("adds one student", async () => {
    signIn("siwes@caritasuni.edu.ng");
    database([COORDINATOR], (sql) => sql.includes("insert into public.memberships") ? [{ id: "new-1", email: "ada@caritasuni.edu.ng" }] : [], schoolLookup);
    const response = await post({
      action: "addStudent", email: "Ada@CaritasUni.edu.ng", fullName: "Ada Obi", matricNumber: "cs/1", department: "Computer Science", session: "2026/2027",
    });
    expect(response.status).toBe(201);
    expect(sqlCalls("insert into public.audit_events")[0][1]?.[3]).toBe("roster.student_added");
  });

  it("only lets the coordinator of an approved school change the roster", async () => {
    signIn("lecturer@caritasuni.edu.ng");
    database([{ ...COORDINATOR, role: "reviewer" }], () => [], schoolLookup);
    expect((await post({ action: "importRoster", csv: CSV })).status).toBe(403);

    signIn("siwes@caritasuni.edu.ng");
    database([COORDINATOR], () => [], (sql) => sql.includes("from public.institutions") ? { ...APPROVED, status: "pending" } : null);
    expect((await post({ action: "importRoster", csv: CSV })).status).toBe(403);
  });

  it("removes only students who haven't signed in", async () => {
    signIn("siwes@caritasuni.edu.ng");
    let deleteSql = "";
    database([COORDINATOR], () => [], (sql) => {
      if (sql.includes("delete from public.memberships")) { deleteSql = sql; return null; }
      return schoolLookup(sql, []);
    });
    const response = await post({ action: "removeStudent", studentId: SCHOOL_UUID });
    expect(response.status).toBe(409);
    expect(deleteSql).toContain("user_id is null and claim_status <> 'claimed'");
    expect(deleteSql).toContain("institution_id = $2");
  });

  it("lets only the platform admin approve a school, once", async () => {
    signIn("siwes@caritasuni.edu.ng");
    database([COORDINATOR]);
    expect((await post({ action: "approveSchool", institutionId: SCHOOL_UUID })).status).toBe(403);

    signIn("admin@siwit.test", "user_admin");
    database([], () => [], (sql, values) => sql.includes("update public.institutions set status")
      ? { id: values[0], name: "Caritas University" } : null);
    const response = await post({ action: "approveSchool", institutionId: SCHOOL_UUID });
    expect(response.status).toBe(200);
    expect(vi.mocked(maybeOne).mock.calls.find(([sql]) => sql.includes("update public.institutions"))?.[1]).toEqual([SCHOOL_UUID, "approved"]);
    expect(sqlCalls("insert into public.audit_events")[0][1]?.[3]).toBe("school.approved");

    database([], () => [], () => null);
    expect((await post({ action: "rejectSchool", institutionId: SCHOOL_UUID })).status).toBe(409);
  });

  it("lists schools for the platform admin only", async () => {
    signIn("siwes@caritasuni.edu.ng");
    database([COORDINATOR]);
    expect((await get("admin")).status).toBe(403);
    signIn("admin@siwit.test");
    database([], (sql) => sql.includes("from public.institutions i") ? [{ id: SCHOOL_ID, status: "pending" }] : []);
    expect(await (await get("admin")).json()).toEqual({ schools: [{ id: SCHOOL_ID, status: "pending" }] });
  });
});
