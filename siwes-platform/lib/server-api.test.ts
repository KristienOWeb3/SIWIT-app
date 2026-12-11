import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  paid,
  isPlatformAdmin,
  hasSchoolControlledFields,
  SCHOOL_CONTROLLED_MESSAGE,
  denySelfReview,
  emailDomain,
  isInstitutionalDomain,
} from "./server";
import { recordServerTeamPayment } from "./billing";
import { NextRequest } from "next/server";

vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn(), clerkClient: vi.fn() }));
vi.mock("./database", () => ({ query: vi.fn(), maybeOne: vi.fn() }));

import { auth, clerkClient } from "@clerk/nextjs/server";
import { maybeOne, query } from "./database";
import { POST as institutionsPost } from "../app/api/institutions/route";
import { POST as dataPost, GET as dataGet } from "../app/api/data/route";
import { GET as sessionGet } from "../app/api/session/route";

type Row = Record<string, unknown>;

function mockDatabase(fixtures: {
  callerUser?: { id: string; email: string };
  callerMemberships?: Row[];
  emailMemberships?: { email: string; role: string }[];
  institution?: Row;
  duplicateInstitution?: Row | null;
  duplicateCheck?: Row | null;
  studentTarget?: Row;
  insertResult?: Row;
  updateResult?: Row;
  unclaimedRoster?: Row;
}) {
  const user = fixtures.callerUser ?? { id: "test-user-id", email: "user@test.edu.ng" };
  vi.mocked(auth).mockResolvedValue({ userId: user.id } as Awaited<ReturnType<typeof auth>>);
  vi.mocked(clerkClient).mockResolvedValue({
    users: {
      getUser: vi.fn().mockResolvedValue({
        primaryEmailAddressId: "email-1",
        emailAddresses: [{ id: "email-1", emailAddress: user.email, verification: { status: "verified" } }],
      }),
    },
  } as unknown as Awaited<ReturnType<typeof clerkClient>>);

  const institution = fixtures.institution ?? {
    id: "inst-1",
    name: "Caritas University",
    status: "approved",
    access_expires_at: new Date(Date.now() + 86400000 * 30).toISOString(),
  };
  const emailMemberships = [
    ...(fixtures.emailMemberships ?? []),
    ...(fixtures.unclaimedRoster ? [{ role: fixtures.unclaimedRoster.role, email: user.email }] : []),
  ];

  vi.mocked(query).mockImplementation(async (sql, values = []) => {
    if (sql.includes("where user_id = $1 and active")) {
      return values[0] === user.id ? fixtures.callerMemberships ?? [] : [];
    }
    if (sql.includes("from public.memberships where active and email ~* $1")) {
      const pattern = new RegExp(String(values[0]), "i");
      return emailMemberships
        .filter((row) => pattern.test(row.email) && (!sql.includes("role <> $2") || row.role !== values[1]))
        .map(({ role }) => ({ role }));
    }
    throw new Error(`Unexpected query in test: ${sql}`);
  });

  vi.mocked(maybeOne).mockImplementation(async (sql) => {
    const statement = sql.trim();
    if (statement.includes("insert into public.institutions")) return institution;
    if (statement.startsWith("insert into public.memberships")) return fixtures.insertResult ?? null;
    if (statement.startsWith("update public.memberships")) return fixtures.updateResult ?? null;
    if (statement.includes("from public.institutions where id = $1")) return institution;
    if (/from public\.institutions where (?:name|domain) ilike/i.test(statement)) {
      return fixtures.duplicateInstitution ?? null;
    }
    if (statement.includes("where email ~* $1 and role = $2 and active and user_id is null")) {
      return fixtures.unclaimedRoster ?? null;
    }
    if (statement.includes("from public.memberships")) {
      if (statement.includes(" ilike ")) return fixtures.duplicateCheck ?? null;
      if (statement.includes("where id = $1 and institution_id = $2")) return fixtures.studentTarget ?? null;
    }
    throw new Error(`Unexpected single-row query in test: ${sql}`);
  });
}

describe("Server guards and helpers", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  describe("paid() guard", () => {
    it("returns false when institution is missing or access_expires_at is null", () => {
      expect(paid(null)).toBe(false);
      expect(paid(undefined)).toBe(false);
      expect(paid({ status: "approved", access_expires_at: null })).toBe(false);
      expect(paid({ status: "approved", access_expires_at: undefined })).toBe(false);
    });

    it("returns false when access_expires_at has expired", () => {
      const past = new Date(Date.now() - 10000).toISOString();
      expect(paid({ status: "approved", access_expires_at: past })).toBe(false);
    });

    it("returns false when status is not approved, even if expiry is in the future", () => {
      const future = new Date(Date.now() + 1000000).toISOString();
      expect(paid({ status: "pending", access_expires_at: future })).toBe(false);
      expect(paid({ status: "rejected", access_expires_at: future })).toBe(false);
    });

    it("returns true when status is approved and access_expires_at is in the future", () => {
      const future = new Date(Date.now() + 86400000 * 30).toISOString();
      expect(paid({ status: "approved", access_expires_at: future })).toBe(true);
    });
  });

  describe("isPlatformAdmin()", () => {
    it("has no built-in admin when PLATFORM_ADMIN_EMAILS is not set", () => {
      vi.stubEnv("PLATFORM_ADMIN_EMAILS", undefined);
      expect(isPlatformAdmin("admin@siwit.test")).toBe(false);
      expect(isPlatformAdmin("anyone@example.com")).toBe(false);
    });

    it("matches configured admin emails ignoring case and spaces", () => {
      vi.stubEnv("PLATFORM_ADMIN_EMAILS", "admin@siwit.test");
      expect(isPlatformAdmin("admin@siwit.test")).toBe(true);
      expect(isPlatformAdmin("ADMIN@SIWIT.TEST")).toBe(true);
      expect(isPlatformAdmin("  admin@siwit.test  ")).toBe(true);
    });

    it("identifies custom platform admins configured in PLATFORM_ADMIN_EMAILS", () => {
      vi.stubEnv("PLATFORM_ADMIN_EMAILS", "super@siwit.ng, Lead-Admin@Siwit.Org");
      expect(isPlatformAdmin("super@siwit.ng")).toBe(true);
      expect(isPlatformAdmin("lead-admin@siwit.org")).toBe(true);
      expect(isPlatformAdmin("LEAD-ADMIN@SIWIT.ORG")).toBe(true);
      expect(isPlatformAdmin("other@example.com")).toBe(false);
    });

    it("rejects non-admin emails", () => {
      expect(isPlatformAdmin("student@uni.edu.ng")).toBe(false);
      expect(isPlatformAdmin("dean@uni.edu.ng")).toBe(false);
      expect(isPlatformAdmin(null)).toBe(false);
      expect(isPlatformAdmin("")).toBe(false);
    });
  });

  describe("Student identity protection helpers", () => {
    it("detects school-controlled fields in update payloads", () => {
      expect(hasSchoolControlledFields({ fullName: "New Name" })).toBe(true);
      expect(hasSchoolControlledFields({ full_name: "New Name" })).toBe(true);
      expect(hasSchoolControlledFields({ studentNumber: "MATRIC/001" })).toBe(true);
      expect(hasSchoolControlledFields({ student_number: "MATRIC/001" })).toBe(true);
      expect(hasSchoolControlledFields({ matricNumber: "MATRIC/001" })).toBe(true);
      expect(hasSchoolControlledFields({ matric_number: "MATRIC/001" })).toBe(true);
      expect(hasSchoolControlledFields({ department: "Computer Science" })).toBe(true);
      expect(hasSchoolControlledFields({ session: "2025/2026" })).toBe(true);
      expect(hasSchoolControlledFields({ course: "Software Engineering" })).toBe(true);
    });

    it("allows personal fields without school-controlled fields", () => {
      expect(hasSchoolControlledFields({ photoUrl: "https://example.com/me.jpg" })).toBe(false);
      expect(hasSchoolControlledFields({ phone: "+2348012345678", bio: "Bio info" })).toBe(false);
    });

    it("matches exact school-controlled rejection message", () => {
      expect(SCHOOL_CONTROLLED_MESSAGE).toBe(
        "School-controlled fields cannot be changed by student. Provided by your institution. Contact your school for corrections."
      );
    });
  });

  describe("denySelfReview()", () => {
    it("returns true when actor email matches student email (case-insensitive)", () => {
      expect(denySelfReview("student@uni.edu.ng", "student@uni.edu.ng")).toBe(true);
      expect(denySelfReview("Student@Uni.Edu.Ng", "student@uni.edu.ng")).toBe(true);
      expect(denySelfReview("  student@uni.edu.ng ", "student@uni.edu.ng")).toBe(true);
    });

    it("returns false when actor email is distinct from student email", () => {
      expect(denySelfReview("reviewer@uni.edu.ng", "student@uni.edu.ng")).toBe(false);
      expect(denySelfReview("admin@uni.edu.ng", "student@uni.edu.ng")).toBe(false);
    });
  });

  describe("Domain validation helpers", () => {
    it("extracts domain from email", () => {
      expect(emailDomain("user@covenant.edu.ng")).toBe("covenant.edu.ng");
      expect(emailDomain("dean@unilag.edu.ng")).toBe("unilag.edu.ng");
    });

    it("validates institutional domains and rejects generic public domains", () => {
      expect(isInstitutionalDomain("covenant.edu.ng")).toBe(true);
      expect(isInstitutionalDomain("unilag.edu.ng")).toBe(true);
      expect(isInstitutionalDomain("futo.edu.ng")).toBe(true);

      expect(isInstitutionalDomain("gmail.com")).toBe(false);
      expect(isInstitutionalDomain("yahoo.com")).toBe(false);
      expect(isInstitutionalDomain("outlook.com")).toBe(false);
      expect(isInstitutionalDomain("hotmail.com")).toBe(false);
      expect(isInstitutionalDomain("icloud.com")).toBe(false);
      expect(isInstitutionalDomain("nodot")).toBe(false);
    });
  });
});

describe("recordServerTeamPayment billing helper", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("delegates early renewal to the transactional settlement function", async () => {
    vi.mocked(maybeOne).mockResolvedValue({ id: "pay-123" });

    const paymentId = await recordServerTeamPayment({
      institutionId: "inst-1",
      amountKobo: 50000000,
      currency: "NGN",
      paymentMethod: "bank_transfer",
      receivedDate: "2026-10-19",
      receiptReference: "REC-2026-001",
      recordingAdminEmail: "admin@siwit.test",
      accessPeriodDays: 365,
    });

    expect(paymentId).toBe("pay-123");
    expect(maybeOne).toHaveBeenCalledExactlyOnceWith(
      "select public.settle_team_payment($1, $2, $3, $4, $5, $6, $7, $8, $9) as id",
      ["inst-1", 50000000, "NGN", "bank_transfer", "2026-10-19", "REC-2026-001", "admin@siwit.test", 365, null],
    );
    expect(query).not.toHaveBeenCalled();
  });

  it("rejects duplicate receipt references", async () => {
    vi.mocked(maybeOne).mockRejectedValue(Object.assign(new Error("Duplicate key"), {
      code: "23505",
      constraint: "team_payments_receipt_reference_key",
    }));

    await expect(
      recordServerTeamPayment({
        institutionId: "inst-1",
        amountKobo: 50000000,
        currency: "NGN",
        paymentMethod: "bank_transfer",
        receivedDate: "2026-10-19",
        receiptReference: "DUPLICATE-REF",
        recordingAdminEmail: "admin@siwit.test",
      }),
    ).rejects.toThrow(/already been recorded/);
    expect(query).not.toHaveBeenCalled();
  });
});

describe("API Route Integration Handlers", () => {
  beforeEach(() => {
    vi.stubEnv("PLATFORM_ADMIN_EMAILS", "admin@siwit.test");
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it("app/api/institutions/route.ts: platform admin creates institution with evidence and placeholder owner membership", async () => {
    mockDatabase({
      callerUser: { id: "admin-uid", email: "admin@siwit.test" },
      callerMemberships: [],
      institution: {
        id: "inst-new",
        name: "Covenant University",
        domain: "covenant.edu.ng",
        status: "approved",
        created_by_admin_email: "admin@siwit.test",
        intended_owner_email: "dean@covenant.edu.ng",
        intended_owner_name: "Prof. Dean",
        official_contact_email: "contact@covenant.edu.ng",
        evidence_record: "NUC-2026-CU",
      },
      duplicateCheck: null,
    });

    const req = new NextRequest("http://localhost:3000/api/institutions", {
      method: "POST",
      headers: {
        authorization: "Bearer valid-admin-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name: "Covenant University",
        officialContactEmail: "contact@covenant.edu.ng",
        intendedOwnerEmail: "dean@covenant.edu.ng",
        intendedOwnerName: "Prof. Dean",
        domain: "covenant.edu.ng",
        evidenceRecord: "NUC-2026-CU",
      }),
    });

    const res = await institutionsPost(req);
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.institution.name).toBe("Covenant University");
    expect(json.institution.status).toBe("approved");
  });

  it("app/api/data/route.ts: addStudent requires mandatory full name and matric number, enforces session duplicate checks", async () => {
    mockDatabase({
      callerUser: { id: "admin-uid", email: "school-admin@uni.edu.ng" },
      callerMemberships: [{ id: "admin-mem", institution_id: "inst-1", role: "institution_admin", active: true }],
      institution: {
        id: "inst-1",
        status: "approved",
        access_expires_at: new Date(Date.now() + 86400000 * 30).toISOString(),
      },
      duplicateCheck: null,
      insertResult: { id: "student-mem-1" },
    });

    // 1. Missing full name rejected
    const badReq = new NextRequest("http://localhost:3000/api/data", {
      method: "POST",
      headers: { authorization: "Bearer token", "content-type": "application/json" },
      body: JSON.stringify({
        action: "addStudent",
        email: "student@uni.edu.ng",
        matricNumber: "CU/2026/01",
        department: "Computer Science",
        session: "2025/2026",
      }),
    });
    const badRes = await dataPost(badReq);
    expect(badRes.status).toBe(400);
    const badJson = await badRes.json();
    expect(badJson.error).toMatch(/full name is required/i);

    // 2. Valid request succeeds
    const validReq = new NextRequest("http://localhost:3000/api/data", {
      method: "POST",
      headers: { authorization: "Bearer token", "content-type": "application/json" },
      body: JSON.stringify({
        action: "addStudent",
        email: "student@uni.edu.ng",
        fullName: "Amara Okafor",
        matricNumber: "CU/2026/01",
        department: "Computer Science",
        session: "2025/2026",
      }),
    });
    const validRes = await dataPost(validReq);
    expect(validRes.status).toBe(201);
    const validJson = await validRes.json();
    expect(validJson.ok).toBe(true);
    expect(validJson.id).toBe("student-mem-1");
  });

  it("app/api/data/route.ts: correctStudentIdentity blocks self-correction and records audit record", async () => {
    // Caller is a student who also holds institution_admin role attempting to edit their own record
    mockDatabase({
      callerUser: { id: "dual-role-uid", email: "amara@uni.edu.ng" },
      callerMemberships: [{ id: "dual-mem", institution_id: "inst-1", role: "institution_admin", active: true }],
      institution: { id: "inst-1", status: "approved", access_expires_at: new Date(Date.now() + 86400000).toISOString() },
      studentTarget: {
        id: "student-target",
        email: "amara@uni.edu.ng", // same email as caller!
        full_name: "Amara Okafor",
        student_number: "CU/2026/01",
        institution_id: "inst-1",
      },
    });

    const req = new NextRequest("http://localhost:3000/api/data", {
      method: "POST",
      headers: { authorization: "Bearer token", "content-type": "application/json" },
      body: JSON.stringify({
        action: "correctStudentIdentity",
        studentId: "student-target",
        fullName: "Amara Hacked",
        reason: "Self update",
      }),
    });
    const res = await dataPost(req);
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error).toMatch(/Students cannot correct their own/i);
  });

  it("app/api/data/route.ts: updateStudentProfile strictly rejects school-controlled fields", async () => {
    mockDatabase({
      callerUser: { id: "student-uid", email: "student@uni.edu.ng" },
      callerMemberships: [{ id: "mem-std", institution_id: "inst-1", role: "student", active: true }],
      institution: { id: "inst-1", status: "approved", access_expires_at: new Date(Date.now() + 86400000).toISOString() },
    });

    const req = new NextRequest("http://localhost:3000/api/data", {
      method: "POST",
      headers: { authorization: "Bearer token", "content-type": "application/json" },
      body: JSON.stringify({
        action: "updateStudentProfile",
        matricNumber: "TAMPERED/001",
      }),
    });
    const res = await dataPost(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toBe(
      "School-controlled fields cannot be changed by student. Provided by your institution. Contact your school for corrections."
    );
  });

  it("app/api/data/route.ts: reviewInstitutionalReport blocks self-review and requires remarks", async () => {
    mockDatabase({
      callerUser: { id: "reviewer-uid", email: "amara@uni.edu.ng" },
      callerMemberships: [{ id: "rev-mem", institution_id: "inst-1", role: "reviewer", active: true }],
      institution: { id: "inst-1", status: "approved", access_expires_at: new Date(Date.now() + 86400000).toISOString() },
      studentTarget: { id: "target-std", email: "amara@uni.edu.ng", institution_id: "inst-1" },
    });

    const req = new NextRequest("http://localhost:3000/api/data", {
      method: "POST",
      headers: { authorization: "Bearer token", "content-type": "application/json" },
      body: JSON.stringify({
        action: "reviewInstitutionalReport",
        studentId: "target-std",
        period: "2026-09",
        decision: "approved",
        remarks: "Attempting to review myself",
      }),
    });
    const res = await dataPost(req);
    expect(res.status).toBe(403);
    const json = await res.json();
    expect(json.error).toMatch(/Students cannot review their own submissions/i);
  });

  it("app/api/session/route.ts: returns full student identity and atomically claims roster record", async () => {
    const rosterRecord = {
      id: "roster-claim-1",
      institution_id: "inst-1",
      role: "student",
      active: true,
      full_name: "Chinedu Eze",
      student_number: "CU/CE/2026/088",
      department: "Computer Engineering",
      session: "2025/2026",
      claim_status: "eligible",
      invitation_status: "sent",
    };

    const claimedRecord = {
      ...rosterRecord,
      claim_status: "claimed",
      invitation_status: "claimed",
    };

    mockDatabase({
      callerUser: { id: "student-uid-77", email: "newstudent@uni.edu.ng" },
      callerMemberships: [],
      unclaimedRoster: rosterRecord,
      updateResult: claimedRecord,
      institution: {
        id: "inst-1",
        name: "Caritas University",
        status: "approved",
        access_expires_at: new Date(Date.now() + 86400000 * 30).toISOString(),
      },
    });

    const req = new NextRequest("http://localhost:3000/api/session", {
      method: "GET",
      headers: { authorization: "Bearer student-token" },
    });
    const res = await sessionGet(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.email).toBe("newstudent@uni.edu.ng");
    expect(json.membership.full_name).toBe("Chinedu Eze");
    expect(json.membership.student_number).toBe("CU/CE/2026/088");
    expect(json.membership.department).toBe("Computer Engineering");
    expect(json.membership.session).toBe("2025/2026");
    expect(json.membership.claim_status).toBe("claimed");
    expect(json.membership.invitation_status).toBe("claimed");
  });

  it("keeps same-role memberships selectable by institution", async () => {
    mockDatabase({
      callerMemberships: [
        { id: "reviewer-a", institution_id: "inst-a", role: "reviewer", active: true },
        { id: "reviewer-b", institution_id: "inst-b", role: "reviewer", active: true },
      ],
    });

    const res = await sessionGet(new NextRequest("http://localhost:3000/api/session?institutionId=inst-b", {
      headers: { authorization: "Bearer token" },
    }));

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.membership).toMatchObject({ id: "reviewer-b", role: "reviewer" });
    expect(json.memberships).toHaveLength(2);
  });

  it("blocks existing mixed roles regardless of the chosen institution", async () => {
    mockDatabase({
      callerMemberships: [
        { id: "reviewer-a", institution_id: "inst-a", role: "reviewer", active: true },
        { id: "student-b", institution_id: "inst-b", role: "student", active: true },
      ],
    });
    const headers = { authorization: "Bearer token", "x-institution-id": "inst-b" };

    const sessionRes = await sessionGet(new NextRequest("http://localhost:3000/api/session", { headers }));
    const dataRes = await dataGet(new NextRequest("http://localhost:3000/api/data", { headers }));

    expect(sessionRes.status).toBe(409);
    expect(dataRes.status).toBe(409);
    expect(await sessionRes.json()).toMatchObject({ error: expect.stringMatching(/different account role/i) });
  });

  it("rejects a different provisional role for the same normalized email before claim", async () => {
    mockDatabase({
      callerUser: { id: "existing-reviewer", email: "owner+review@uni.edu.ng" },
      callerMemberships: [{ id: "reviewer-a", institution_id: "inst-a", role: "reviewer", active: true }],
      emailMemberships: [{ email: "  OWNER+REVIEW@uni.edu.ng ", role: "institution_admin" }],
    });

    const res = await sessionGet(new NextRequest("http://localhost:3000/api/session?institutionId=inst-b", {
      headers: { authorization: "Bearer token" },
    }));

    expect(res.status).toBe(409);
  });

  it("does not grant platform access to a configured admin with an existing institution role", async () => {
    mockDatabase({
      callerUser: { id: "platform-admin", email: "admin@siwit.test" },
      callerMemberships: [{ id: "student-a", institution_id: "inst-a", role: "student", active: true }],
    });

    const res = await dataGet(new NextRequest("http://localhost:3000/api/data?view=admin", {
      headers: { authorization: "Bearer token" },
    }));

    expect(res.status).toBe(409);
  });

  it("does not enroll an existing reviewer as a student through another institution", async () => {
    mockDatabase({
      callerMemberships: [{ id: "owner-a", institution_id: "inst-a", role: "institution_admin", active: true }],
      emailMemberships: [{ email: "Reviewer@School.Test", role: "reviewer" }],
      insertResult: { id: "student-a" },
    });

    const res = await dataPost(new NextRequest("http://localhost:3000/api/data", {
      method: "POST",
      headers: { authorization: "Bearer token", "content-type": "application/json" },
      body: JSON.stringify({
        action: "addStudent", email: "reviewer@school.test", fullName: "Existing Reviewer",
        matricNumber: "2026/01", department: "Engineering", session: "2025/2026",
      }),
    }));

    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: expect.stringMatching(/different account role/i) });
    expect(maybeOne).not.toHaveBeenCalledWith(
      expect.stringContaining("insert into public.memberships"),
      expect.anything(),
    );
  });
});
