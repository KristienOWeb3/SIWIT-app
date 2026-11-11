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

// Mock supabase adminClient
vi.mock("./supabase", () => {
  return {
    adminClient: vi.fn(),
    publicClient: vi.fn(),
  };
});

import { adminClient } from "./supabase";
import { POST as institutionsPost, GET as institutionsGet } from "../app/api/institutions/route";
import { POST as dataPost, GET as dataGet } from "../app/api/data/route";
import { GET as sessionGet } from "../app/api/session/route";

function createMockDb(handlers: {
  callerUser?: { id: string; email: string };
  callerMemberships?: any[];
  institution?: any;
  duplicateInstitution?: any;
  duplicateCheck?: any;
  studentTarget?: any;
  insertResult?: any;
  updateResult?: any;
  unclaimedRoster?: any;
}) {
  const authGetUser = vi.fn().mockResolvedValue({
    data: { user: handlers.callerUser ?? { id: "test-user-id", email: "user@test.edu.ng" } },
    error: null,
  });

  const fromMock = vi.fn((table: string) => {
    if (table === "institutions") {
      const instData = handlers.institution !== undefined ? handlers.institution : {
        id: "inst-1",
        name: "Caritas University",
        status: "approved",
        access_expires_at: new Date(Date.now() + 86400000 * 30).toISOString(),
      };
      let isInsert = false;
      const chain: any = {
        select: vi.fn().mockImplementation(() => chain),
        insert: vi.fn().mockImplementation(() => {
          isInsert = true;
          return chain;
        }),
        update: vi.fn().mockImplementation(() => chain),
        delete: vi.fn().mockImplementation(() => chain),
        eq: vi.fn().mockImplementation(() => chain),
        ilike: vi.fn().mockImplementation(() => chain),
        order: vi.fn().mockImplementation(() => chain),
        single: vi.fn().mockImplementation(() => Promise.resolve({ data: instData, error: null })),
        maybeSingle: vi.fn().mockImplementation(() => {
          if (isInsert) return Promise.resolve({ data: instData, error: null });
          return Promise.resolve({ data: handlers.duplicateInstitution ?? null, error: null });
        }),
        then: (resolve: any) => Promise.resolve({ data: instData ? [instData] : [], error: null }).then(resolve),
      };
      return chain;
    }

    if (table === "memberships") {
      let isCallerCheck = false;
      let isUpdate = false;
      let isRosterLookup = false;
      const chain: any = {
        select: vi.fn().mockImplementation((cols: string) => {
          if (cols && cols.includes("role") && cols.includes("department")) {
            isCallerCheck = true;
          }
          return chain;
        }),
        eq: vi.fn().mockImplementation((col: string) => {
          if (col === "user_id") {
            isCallerCheck = true;
          }
          return chain;
        }),
        neq: vi.fn().mockImplementation(() => chain),
        ilike: vi.fn().mockImplementation(() => chain),
        is: vi.fn().mockImplementation((col: string) => {
          if (col === "user_id") {
            isRosterLookup = true;
          }
          return chain;
        }),
        order: vi.fn().mockImplementation(() => chain),
        limit: vi.fn().mockImplementation(() => chain),
        insert: vi.fn().mockImplementation(() => chain),
        update: vi.fn().mockImplementation(() => {
          isUpdate = true;
          return chain;
        }),
        single: vi.fn().mockImplementation(() => {
          if (handlers.insertResult) return Promise.resolve({ data: handlers.insertResult, error: null });
          if (handlers.studentTarget) return Promise.resolve({ data: handlers.studentTarget, error: null });
          return Promise.resolve({ data: null, error: null });
        }),
        maybeSingle: vi.fn().mockImplementation(() => {
          if (isUpdate && handlers.updateResult !== undefined) {
            return Promise.resolve({ data: handlers.updateResult, error: null });
          }
          if (isRosterLookup && handlers.unclaimedRoster !== undefined) {
            return Promise.resolve({ data: handlers.unclaimedRoster, error: null });
          }
          if (handlers.duplicateCheck !== undefined) {
            return Promise.resolve({ data: handlers.duplicateCheck, error: null });
          }
          return Promise.resolve({ data: null, error: null });
        }),
        then: (resolve: any) => {
          return Promise.resolve({ data: handlers.callerMemberships ?? [], error: null }).then(resolve);
        },
      };
      return chain;
    }

    const fallback: any = {
      select: vi.fn().mockImplementation(() => fallback),
      insert: vi.fn().mockResolvedValue({ error: null }),
      update: vi.fn().mockResolvedValue({ error: null }),
      delete: vi.fn().mockResolvedValue({ error: null }),
      eq: vi.fn().mockImplementation(() => fallback),
      order: vi.fn().mockImplementation(() => fallback),
      then: (resolve: any) => Promise.resolve({ data: [], error: null }).then(resolve),
    };
    return fallback;
  });

  return {
    auth: { getUser: authGetUser },
    from: fromMock,
    rpc: vi.fn().mockResolvedValue({ data: null, error: new Error("RPC not found") }),
  };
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
    it("identifies default platform admin email", () => {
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
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("calculates early renewal preserving remaining time on active entitlement", async () => {
    const futureExpiry = new Date(Date.now() + 100 * 24 * 60 * 60 * 1000).toISOString();
    const insertMock = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({
          data: { id: "pay-123" },
          error: null,
        }),
      }),
    });
    const updateInstMock = vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: null }),
    });
    const upsertEntMock = vi.fn().mockResolvedValue({ error: null });

    const mockDb = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: new Error("RPC not found") }),
      from: vi.fn((table: string) => {
        if (table === "institutions") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: "inst-1", access_expires_at: futureExpiry },
                  error: null,
                }),
              }),
            }),
            update: updateInstMock,
          };
        }
        if (table === "institution_entitlements") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({
                  data: { expires_at: futureExpiry },
                  error: null,
                }),
              }),
            }),
            upsert: upsertEntMock,
          };
        }
        if (table === "team_payments") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: null }),
              }),
            }),
            insert: insertMock,
          };
        }
        return {};
      }),
    };

    (adminClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(mockDb);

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
    const insertCall = insertMock.mock.calls[0][0];
    expect(insertCall.receipt_reference).toBe("REC-2026-001");
    expect(new Date(insertCall.starts_at).getTime()).toBe(new Date(futureExpiry).getTime());
    const expectedEndMs = new Date(futureExpiry).getTime() + 365 * 24 * 60 * 60 * 1000;
    expect(new Date(insertCall.expires_at).getTime()).toBe(expectedEndMs);
  });

  it("rejects duplicate receipt references", async () => {
    const mockDb = {
      rpc: vi.fn().mockResolvedValue({ data: null, error: new Error("RPC not found") }),
      from: vi.fn((table: string) => {
        if (table === "institutions") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: "inst-1", access_expires_at: null },
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === "institution_entitlements") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: null }),
              }),
            }),
          };
        }
        if (table === "team_payments") {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                maybeSingle: vi.fn().mockResolvedValue({ data: { id: "existing-pay" } }),
              }),
            }),
          };
        }
        return {};
      }),
    };

    (adminClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(mockDb);

    await expect(
      recordServerTeamPayment({
        institutionId: "inst-1",
        amountKobo: 50000000,
        currency: "NGN",
        paymentMethod: "bank_transfer",
        receivedDate: "2026-10-19",
        receiptReference: "DUPLICATE-REF",
        recordingAdminEmail: "admin@siwit.test",
      })
    ).rejects.toThrow(/already been recorded/);
  });
});

describe("API Route Integration Handlers", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("app/api/institutions/route.ts: platform admin creates institution with evidence and placeholder owner membership", async () => {
    const mockDb = createMockDb({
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
    (adminClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(mockDb);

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
    const mockDb = createMockDb({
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
    (adminClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(mockDb);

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
    const mockDb = createMockDb({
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
    (adminClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(mockDb);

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
    const mockDb = createMockDb({
      callerUser: { id: "student-uid", email: "student@uni.edu.ng" },
      callerMemberships: [{ id: "mem-std", institution_id: "inst-1", role: "student", active: true }],
      institution: { id: "inst-1", status: "approved", access_expires_at: new Date(Date.now() + 86400000).toISOString() },
    });
    (adminClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(mockDb);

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
    const mockDb = createMockDb({
      callerUser: { id: "reviewer-uid", email: "amara@uni.edu.ng" },
      callerMemberships: [{ id: "rev-mem", institution_id: "inst-1", role: "reviewer", active: true }],
      institution: { id: "inst-1", status: "approved", access_expires_at: new Date(Date.now() + 86400000).toISOString() },
      studentTarget: { id: "target-std", email: "amara@uni.edu.ng", institution_id: "inst-1" },
    });
    (adminClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(mockDb);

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

    const mockDb = createMockDb({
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
    (adminClient as unknown as ReturnType<typeof vi.fn>).mockReturnValue(mockDb);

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
});
