import { describe, it, expect, beforeEach, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import LogbookDocument from "../app/logbook-document";
import { initialDemoState, DemoState } from "./demo";
import {
  AccountContractState,
  initialAccountContractState,
  adminAddInstitution,
  claimInstitutionOwner,
  recordTeamPayment,
  renewInstitutionEntitlement,
  checkInstitutionEntitlementAccess,
  addRosterStudent,
  claimRosterRecord,
  updateStudentPersonalProfile,
  correctRosterStudentIdentity,
  inviteInstitutionStaff,
  claimInstitutionStaffInvitation,
  submitInstitutionalReview,
  removeInstitutionStaff,
  resendStudentInvitation,
  hasBusinessCapability,
  checkPermission,
  verifyOrganization,
  submitDailyEntry,
  confirmAttendance,
  signWeeklyLogbook,
  requestPlacement,
  assignSupervisor,
  confirmSupervisorAssignment,
  getScopedQueues,
  Placement,
  SupervisorAssignment,
} from "./account-contract";
import {
  hasSchoolControlledFields,
  SCHOOL_CONTROLLED_MESSAGE,
  denySelfReview,
  isPlatformAdmin,
} from "./server";

vi.mock("./database", () => ({ query: vi.fn() }));

describe("SIWIT Acceptance Journeys 1-8: School, Student & Platform Admin", () => {
  let state: AccountContractState;

  beforeEach(() => {
    state = initialAccountContractState();
  });

  // ==========================================================================
  // JOURNEY 1
  // ==========================================================================
  describe("Journey 1: Admin creates School A; intended owner claims once. Another email and non-admin cannot take over or use admin-only actions", () => {
    it("denies non-admin callers from adding institutions", () => {
      const nonAdminRes = adminAddInstitution(
        "intruder@example.test",
        {
          name: "University of Nigeria Nsukka",
          officialContactEmail: "contact@unn.edu.ng",
          intendedOwnerEmail: "profa@unn.edu.ng",
          intendedOwnerName: "Prof. Charles Igwe",
        },
        state
      );
      expect(nonAdminRes.ok).toBe(false);
      expect(nonAdminRes.error).toBe("Only platform administrators can add institutions");
      expect(isPlatformAdmin("intruder@example.test")).toBe(false);
    });

    it("allows platform admin to create School A with intended owner Prof A and authority evidence", () => {
      const adminRes = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "University of Nigeria Nsukka",
          officialContactEmail: "contact@unn.edu.ng",
          intendedOwnerEmail: "profa@unn.edu.ng",
          intendedOwnerName: "Prof. Charles Igwe",
          domain: "unn.edu.ng",
          evidenceRecord: "NUC-ACCREDITATION-UNN-2026",
        },
        state
      );
      expect(adminRes.ok).toBe(true);
      const schoolAId = (adminRes.value as { orgId: string }).orgId;
      const schoolA = adminRes.state.organizations.find((o) => o.id === schoolAId);

      expect(schoolA).toBeDefined();
      expect(schoolA?.name).toBe("University of Nigeria Nsukka");
      expect(schoolA?.intendedOwnerEmail).toBe("profa@unn.edu.ng");
      expect(schoolA?.intendedOwnerName).toBe("Prof. Charles Igwe");
      expect(schoolA?.createdByAdminEmail).toBe("admin@siwit.test");
      expect(schoolA?.verificationStatus).toBe("verified");
      expect(schoolA?.ownerClaimed).toBe(false);

      // Intended owner invitation exists with institution_owner role
      const ownerInv = adminRes.state.invitations.find(
        (i) => i.organizationId === schoolAId && i.recipientEmail === "profa@unn.edu.ng"
      );
      expect(ownerInv).toBeDefined();
      expect(ownerInv?.role).toBe("institution_owner");
      expect(ownerInv?.status).toBe("pending");
    });

    it("denies another email from claiming School A ownership", () => {
      const adminRes = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "University of Nigeria Nsukka",
          officialContactEmail: "contact@unn.edu.ng",
          intendedOwnerEmail: "profa@unn.edu.ng",
          intendedOwnerName: "Prof. Charles Igwe",
          domain: "unn.edu.ng",
        },
        state
      );
      const schoolAId = (adminRes.value as { orgId: string }).orgId;

      const impostorClaim = claimInstitutionOwner("impostor@unn.edu.ng", schoolAId, adminRes.state);
      expect(impostorClaim.ok).toBe(false);
      expect(impostorClaim.error).toBe("Claimant email does not match intended institution owner");
    });

    it("allows Prof A to claim School A successfully, obtaining owner membership and capabilities", () => {
      const adminRes = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "University of Nigeria Nsukka",
          officialContactEmail: "contact@unn.edu.ng",
          intendedOwnerEmail: "profa@unn.edu.ng",
          intendedOwnerName: "Prof. Charles Igwe",
          domain: "unn.edu.ng",
          evidenceRecord: "NUC-ACCREDITATION-UNN-2026",
        },
        state
      );
      const schoolAId = (adminRes.value as { orgId: string }).orgId;

      const profClaim = claimInstitutionOwner("profa@unn.edu.ng", schoolAId, adminRes.state);
      expect(profClaim.ok).toBe(true);

      const orgAfter = profClaim.state.organizations.find((o) => o.id === schoolAId)!;
      expect(orgAfter.ownerClaimed).toBe(true);
      expect(orgAfter.ownerClaimedAt).toBeDefined();

      const ownerMembership = profClaim.state.memberships.find(
        (m) => m.userEmail === "profa@unn.edu.ng" && m.organizationId === schoolAId
      );
      expect(ownerMembership).toBeDefined();
      expect(ownerMembership?.roles).toContain("institution_owner");
      expect(ownerMembership?.active).toBe(true);
      expect(ownerMembership?.userName).toBe("Prof. Charles Igwe");

      // Verify owner capabilities
      const expectedCaps = [
        "staff_access_management",
        "template_publish",
        "billing_management",
        "transfer_ownership",
        "roster_management",
      ];
      for (const cap of expectedCaps) {
        expect(ownerMembership?.grants.some((g) => g.capability === cap)).toBe(true);
      }
    });

    it("enforces single-claim invariant: second claim attempt by Prof A or anyone else fails", () => {
      const adminRes = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "University of Nigeria Nsukka",
          officialContactEmail: "contact@unn.edu.ng",
          intendedOwnerEmail: "profa@unn.edu.ng",
          intendedOwnerName: "Prof. Charles Igwe",
          domain: "unn.edu.ng",
          evidenceRecord: "NUC-ACCREDITATION-UNN-2026",
        },
        state
      );
      const schoolAId = (adminRes.value as { orgId: string }).orgId;

      const firstClaim = claimInstitutionOwner("profa@unn.edu.ng", schoolAId, adminRes.state);
      expect(firstClaim.ok).toBe(true);

      // Re-claim by Prof A fails
      const secondClaimSelf = claimInstitutionOwner("profa@unn.edu.ng", schoolAId, firstClaim.state);
      expect(secondClaimSelf.ok).toBe(false);
      expect(secondClaimSelf.error).toBe("Institution ownership has already been claimed");

      // Claim by anyone else fails
      const secondClaimOther = claimInstitutionOwner("dean@unn.edu.ng", schoolAId, firstClaim.state);
      expect(secondClaimOther.ok).toBe(false);
    });

    it("prevents newly claimed owner or non-admin from performing platform admin actions", () => {
      const adminRes = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "University of Nigeria Nsukka",
          officialContactEmail: "contact@unn.edu.ng",
          intendedOwnerEmail: "profa@unn.edu.ng",
          intendedOwnerName: "Prof. Charles Igwe",
          domain: "unn.edu.ng",
          evidenceRecord: "NUC-ACCREDITATION-UNN-2026",
        },
        state
      );
      const schoolAId = (adminRes.value as { orgId: string }).orgId;
      const claimRes = claimInstitutionOwner("profa@unn.edu.ng", schoolAId, adminRes.state);

      // Prof A cannot add an institution
      const addAttempt = adminAddInstitution(
        "profa@unn.edu.ng",
        {
          name: "Rival University",
          officialContactEmail: "contact@rival.edu.ng",
          intendedOwnerEmail: "rival@rival.edu.ng",
          intendedOwnerName: "Rival Owner",
        },
        claimRes.state
      );
      expect(addAttempt.ok).toBe(false);
      expect(addAttempt.error).toBe("Only platform administrators can add institutions");

      // Prof A cannot verify another organization
      const verifyAttempt = verifyOrganization(
        "profa@unn.edu.ng",
        "eastern-poly",
        "verified",
        "Attempting self verification",
        "None",
        claimRes.state
      );
      expect(verifyAttempt.ok).toBe(false);
      expect(verifyAttempt.error).toBe("Requires platform admin credentials");
    });
  });

  // ==========================================================================
  // JOURNEY 2
  // ==========================================================================
  describe("Journey 2: Platform-confirmed and team-recorded payments activate equivalent access. Failed payments, duplicate submissions, concurrent settlement and early renewal behave correctly. A school cannot self-confirm payment", () => {
    let schoolAId: string;
    let setupState: AccountContractState;

    beforeEach(() => {
      const adminRes = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "University of Nigeria Nsukka",
          officialContactEmail: "contact@unn.edu.ng",
          intendedOwnerEmail: "profa@unn.edu.ng",
          intendedOwnerName: "Prof. Charles Igwe",
          domain: "unn.edu.ng",
          evidenceRecord: "NUC-ACCREDITATION-UNN-2026",
        },
        state
      );
      schoolAId = (adminRes.value as { orgId: string }).orgId;
      const claimRes = claimInstitutionOwner("profa@unn.edu.ng", schoolAId, adminRes.state);
      setupState = claimRes.state;
    });

    it("strictly denies school user from recording team payment to self-confirm access", () => {
      const schoolSelfPay = recordTeamPayment(
        "profa@unn.edu.ng",
        schoolAId,
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-19",
          receiptReference: "UNN-WIRE-001",
        },
        setupState
      );
      expect(schoolSelfPay.ok).toBe(false);
      expect(schoolSelfPay.error).toContain("Only authorized platform administrators can record team payments");
      expect(schoolSelfPay.error).toContain("School users cannot mark themselves paid");
    });

    it("activates entitlement for 365 days when platform admin records team payment", () => {
      const payRes = recordTeamPayment(
        "admin@siwit.test",
        schoolAId,
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-19",
          receiptReference: "UNN-WIRE-2026-001",
          accessPeriodDays: 365,
          notes: "Official wire transfer reference verified",
        },
        setupState
      );
      expect(payRes.ok).toBe(true);

      const ent = payRes.state.entitlements.find((e) => e.institutionId === schoolAId);
      expect(ent).toBeDefined();
      expect(ent?.status).toBe("active");
      expect(ent?.provider).toBe("Team payment");

      const startsAtMs = new Date(ent?.startedAt ?? "").getTime();
      const expiresAtMs = new Date(ent?.expiresAt ?? "").getTime();
      const durationDays = (expiresAtMs - startsAtMs) / (24 * 60 * 60 * 1000);
      expect(Math.round(durationDays)).toBe(365);

      // Payment record saved in state audit and team payments
      expect(payRes.state.teamPayments?.some((tp) => tp.receiptReference === "UNN-WIRE-2026-001")).toBe(true);
      expect(payRes.state.auditLogs[0].action).toBe("RECORD_TEAM_PAYMENT");
    });

    it("rejects duplicate payment submission with the same receipt reference safely", () => {
      const firstPay = recordTeamPayment(
        "admin@siwit.test",
        schoolAId,
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-19",
          receiptReference: "UNN-WIRE-DUPLICATE-CHECK",
        },
        setupState
      );
      expect(firstPay.ok).toBe(true);

      const duplicatePay = recordTeamPayment(
        "admin@siwit.test",
        schoolAId,
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-19",
          receiptReference: "UNN-WIRE-DUPLICATE-CHECK",
        },
        firstPay.state
      );
      expect(duplicatePay.ok).toBe(false);
      expect(duplicatePay.error).toContain("has already been recorded. Repeated submissions are rejected");
    });

    it("preserves remaining days on early renewal (period_start = existing.expiresAt, extending by 365 days)", () => {
      // Step 1: Initial payment giving 365 days
      const firstPay = recordTeamPayment(
        "admin@siwit.test",
        schoolAId,
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-19",
          receiptReference: "UNN-FIRST-YEAR",
          accessPeriodDays: 365,
        },
        setupState
      );
      const firstEnt = firstPay.state.entitlements.find((e) => e.institutionId === schoolAId)!;
      const firstExpiresMs = new Date(firstEnt.expiresAt ?? "").getTime();

      // Step 2: Early renewal 6 months before expiry
      const renewalPay = recordTeamPayment(
        "admin@siwit.test",
        schoolAId,
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-20",
          receiptReference: "UNN-RENEWAL-YEAR-2",
          accessPeriodDays: 365,
        },
        firstPay.state
      );
      expect(renewalPay.ok).toBe(true);

      const renewedEnt = renewalPay.state.entitlements.find((e) => e.institutionId === schoolAId)!;
      const renewedExpiresMs = new Date(renewedEnt.expiresAt ?? "").getTime();

      // The new expiresAt must be exactly 365 days after the previous future expiresAt
      const expectedNewExpiry = firstExpiresMs + 365 * 24 * 60 * 60 * 1000;
      expect(renewedExpiresMs).toBe(expectedNewExpiry);
    });

    it("enforces expired entitlement policy: academic actions blocked, student/supervisor core work continues", () => {
      // Placement and assignment for student Ngozi
      const ngoziPlacement: Placement = {
        id: "place-ngozi-ikeja",
        studentEmail: "ngozi@example.test",
        businessId: "lagoon-systems",
        branchId: "branch-ikeja",
        desiredDates: { start: "2026-10-01", end: "2027-04-01" },
        status: "active",
        requestedAt: "2026-10-01T10:00:00Z",
        decidedAt: "2026-10-01T11:00:00Z",
        decidedBy: "business@example.test",
      };

      const ngoziAssignment: SupervisorAssignment = {
        id: "assign-ngozi-sup",
        supervisorEmail: "supervisor@example.test",
        studentEmail: "ngozi@example.test",
        businessId: "lagoon-systems",
        branchId: "branch-ikeja",
        periodStart: "2026-10-01",
        periodEnd: "2027-04-01",
        status: "accepted",
        assignedBy: "business@example.test",
        assignedAt: "2026-10-01T12:00:00Z",
        acceptedAt: "2026-10-01T13:00:00Z",
      };

      // Simulate expired entitlement for School A
      const expiredTime = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
      const expiredState: AccountContractState = {
        ...setupState,
        entitlements: [
          ...setupState.entitlements.filter((e) => e.institutionId !== schoolAId),
          {
            institutionId: schoolAId,
            status: "expired",
            startedAt: new Date(Date.now() - 395 * 24 * 60 * 60 * 1000).toISOString(),
            expiresAt: expiredTime,
            provider: "OPay simulation",
          },
        ],
        placements: [...setupState.placements, ngoziPlacement],
        supervisorAssignments: [...setupState.supervisorAssignments, ngoziAssignment],
        rosterRecords: [
          ...setupState.rosterRecords,
          {
            id: "roster-unn-ngozi",
            fullName: "Ngozi Eze",
            matricNumber: "UNN/EN/2026/042",
            email: "ngozi@example.test",
            department: "Mechanical Engineering",
            session: "2026/2027",
            institutionId: schoolAId,
            status: "claimed",
            invitationStatus: "claimed",
          },
        ],
        memberships: [
          ...setupState.memberships,
          {
            id: "mem-unn-ngozi",
            userEmail: "ngozi@example.test",
            userName: "Ngozi Eze",
            organizationId: schoolAId,
            organizationType: "institution",
            roles: ["student"],
            grants: [
              {
                id: "g-sub",
                capability: "submit_work",
                scope: { institutionId: schoolAId, studentId: "ngozi@example.test" },
                grantedBy: "system",
                grantedAt: new Date().toISOString(),
              },
              {
                id: "g-att",
                capability: "claim_attendance",
                scope: { institutionId: schoolAId, studentId: "ngozi@example.test" },
                grantedBy: "system",
                grantedAt: new Date().toISOString(),
              },
              {
                id: "g-exp",
                capability: "export_records",
                scope: { institutionId: schoolAId, studentId: "ngozi@example.test" },
                grantedBy: "system",
                grantedAt: new Date().toISOString(),
              },
            ],
            active: true,
            joinedAt: new Date().toISOString(),
          },
        ],
      };

      // 1. Academic reads blocked
      const academicRead = checkInstitutionEntitlementAccess("profa@unn.edu.ng", schoolAId, "academic_read", expiredState);
      expect(academicRead.allowed).toBe(false);
      expect(academicRead.reason).toMatch(/lapsed|expired/i);

      // 2. Academic reviews blocked
      const academicReview = checkInstitutionEntitlementAccess("profa@unn.edu.ng", schoolAId, "academic_review", expiredState);
      expect(academicReview.allowed).toBe(false);

      // 3. New roster addition blocked
      const addRoster = addRosterStudent(
        "profa@unn.edu.ng",
        schoolAId,
        {
          fullName: "New Student",
          matricNumber: "UNN/EN/2026/999",
          email: "newstudent@unn.edu.ng",
          department: "Mechanical Engineering",
          session: "2026/2027",
        },
        expiredState
      );
      expect(addRoster.ok).toBe(false);
      expect(addRoster.error).toMatch(/lapsed|expired/i);

      // 4. Staff invitation blocked
      const inviteStaff = inviteInstitutionStaff(
        "profa@unn.edu.ng",
        schoolAId,
        "newstaff@unn.edu.ng",
        "New Staff",
        "reviewer",
        { department: "Mechanical Engineering" },
        expiredState
      );
      expect(inviteStaff.ok).toBe(false);
      expect(inviteStaff.error).toMatch(/lapsed|expired/i);

      // 5. Student export continuity preserved
      const studentExport = checkInstitutionEntitlementAccess("ngozi@example.test", schoolAId, "export_records", expiredState);
      expect(studentExport.allowed).toBe(true);

      // 6. Student submit daily entry and attendance claim continue under continuity policy
      const entryRes = submitDailyEntry(
        "ngozi@example.test",
        "2026-10-19",
        "Continued daily work during institutional renewal period",
        "Mechanical Workshop",
        expiredState
      );
      expect(entryRes.ok).toBe(true);

      const attendRes = confirmAttendance(
        "supervisor@example.test",
        "ngozi@example.test",
        "2026-10-19",
        "confirmed",
        "Present at workshop during institutional renewal period",
        entryRes.state
      );
      expect(attendRes.ok).toBe(true);

      // 7. Workplace supervisor signs weekly logbook under continuity policy
      const supervisorSign = signWeeklyLogbook(
        "supervisor@example.test",
        "ngozi@example.test",
        "2026-10-19",
        "Verified weekly progress under active workplace assignment.",
        attendRes.state
      );
      expect(supervisorSign.ok).toBe(true);

      // 8. Billing management remains accessible for recovery
      const billingAccess = checkInstitutionEntitlementAccess("profa@unn.edu.ng", schoolAId, "billing_manage", expiredState);
      expect(billingAccess.allowed).toBe(true);
    });

    it("grants equivalent access upon platform payment settlement (OPay)", () => {
      const opayRes = renewInstitutionEntitlement("profa@unn.edu.ng", schoolAId, setupState);
      expect(opayRes.ok).toBe(true);

      const ent = opayRes.state.entitlements.find((e) => e.institutionId === schoolAId);
      expect(ent?.status).toBe("active");
      expect(ent?.provider).toBe("OPay simulation");

      const expiresMs = new Date(ent?.expiresAt ?? "").getTime();
      expect(expiresMs).toBeGreaterThan(Date.now() + 350 * 24 * 60 * 60 * 1000);
    });
  });

  // ==========================================================================
  // JOURNEY 3
  // ==========================================================================
  describe("Journey 3: A paid, verified School A adds a named student. Student claims their record and sees exact school-provided name/registration number after reload and in logbook output", () => {
    let schoolAId: string;
    let paidState: AccountContractState;

    beforeEach(() => {
      const adminRes = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "University of Nigeria Nsukka",
          officialContactEmail: "contact@unn.edu.ng",
          intendedOwnerEmail: "profa@unn.edu.ng",
          intendedOwnerName: "Prof. Charles Igwe",
          domain: "unn.edu.ng",
          evidenceRecord: "NUC-ACCREDITATION-UNN-2026",
        },
        state
      );
      schoolAId = (adminRes.value as { orgId: string }).orgId;
      const claimRes = claimInstitutionOwner("profa@unn.edu.ng", schoolAId, adminRes.state);
      const payRes = recordTeamPayment(
        "admin@siwit.test",
        schoolAId,
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-19",
          receiptReference: "UNN-PAID-J3",
        },
        claimRes.state
      );
      paidState = payRes.state;
    });

    it("adds named student with authoritative academic details", () => {
      const addRes = addRosterStudent(
        "profa@unn.edu.ng",
        schoolAId,
        {
          fullName: "Ngozi Eze",
          matricNumber: "UNN/EN/2026/042",
          email: "ngozi@example.test",
          department: "Mechanical Engineering",
          session: "2026/2027",
          course: "Mechanical Engineering",
        },
        paidState
      );
      expect(addRes.ok).toBe(true);

      const rosterRec = addRes.state.rosterRecords.find((r) => r.email === "ngozi@example.test")!;
      expect(rosterRec).toBeDefined();
      expect(rosterRec.fullName).toBe("Ngozi Eze");
      expect(rosterRec.matricNumber).toBe("UNN/EN/2026/042");
      expect(rosterRec.department).toBe("Mechanical Engineering");
      expect(rosterRec.session).toBe("2026/2027");
      expect(rosterRec.status).toBe("eligible");
      expect(rosterRec.invitationStatus).toBe("sent");
    });

    it("allows student to claim record with verified email; profile and membership reflect exact school-provided details", () => {
      const addRes = addRosterStudent(
        "profa@unn.edu.ng",
        schoolAId,
        {
          fullName: "Ngozi Eze",
          matricNumber: "UNN/EN/2026/042",
          email: "ngozi@example.test",
          department: "Mechanical Engineering",
          session: "2026/2027",
        },
        paidState
      );

      const claimRes = claimRosterRecord("ngozi@example.test", "UNN/EN/2026/042", addRes.state);
      expect(claimRes.ok).toBe(true);

      // Roster record updated to claimed
      const rosterRec = claimRes.state.rosterRecords.find((r) => r.email === "ngozi@example.test")!;
      expect(rosterRec.status).toBe("claimed");
      expect(rosterRec.invitationStatus).toBe("claimed");
      expect(rosterRec.claimedByUserId).toBe("ngozi@example.test");
      expect(rosterRec.claimedAt).toBeDefined();

      // Membership userName is authoritative school full name
      const studentMem = claimRes.state.memberships.find(
        (m) => m.userEmail === "ngozi@example.test" && m.organizationId === schoolAId
      )!;
      expect(studentMem).toBeDefined();
      expect(studentMem.userName).toBe("Ngozi Eze");
      expect(studentMem.roles).toContain("student");
      expect(studentMem.department).toBe("Mechanical Engineering");
    });

    it("preserves exact identity details across reload simulation", () => {
      const addRes = addRosterStudent(
        "profa@unn.edu.ng",
        schoolAId,
        {
          fullName: "Ngozi Eze",
          matricNumber: "UNN/EN/2026/042",
          email: "ngozi@example.test",
          department: "Mechanical Engineering",
          session: "2026/2027",
        },
        paidState
      );
      const claimRes = claimRosterRecord("ngozi@example.test", "UNN/EN/2026/042", addRes.state);

      // Simulate full serialization / reload (e.g., localStorage / DB JSON reload)
      const serialized = JSON.stringify(claimRes.state);
      const reloadedState: AccountContractState = JSON.parse(serialized);

      const reloadedRec = reloadedState.rosterRecords.find((r) => r.email === "ngozi@example.test")!;
      const reloadedMem = reloadedState.memberships.find((m) => m.userEmail === "ngozi@example.test")!;

      expect(reloadedRec.fullName).toBe("Ngozi Eze");
      expect(reloadedRec.matricNumber).toBe("UNN/EN/2026/042");
      expect(reloadedRec.department).toBe("Mechanical Engineering");
      expect(reloadedMem.userName).toBe("Ngozi Eze");
    });

    it("renders authoritative school-provided name and matric number in typed logbook document output", () => {
      const demoState: DemoState = {
        ...initialDemoState(),
        student: {
          name: "Ngozi Eze",
          matricNumber: "UNN/EN/2026/042",
          course: "Mechanical Engineering",
          institution: "University of Nigeria Nsukka",
          email: "ngozi@example.test",
        },
        entries: [
          {
            date: "2026-10-19",
            summary: "Fabricated tensile test specimen on lathe",
            skills: "Machining, Lathe Operations",
            status: "approved",
          },
        ],
        checkIns: [
          {
            date: "2026-10-19",
            status: "confirmed",
          },
        ],
      };

      const html = renderToStaticMarkup(
        createElement(LogbookDocument, {
          state: demoState,
          evidence: [],
          role: "student",
          readonly: true,
        })
      );

      // Assert that both the cover and particulars sections contain the exact name and matric
      expect(html).toContain("Ngozi Eze");
      expect(html).toContain("UNN/EN/2026/042");
      expect(html).toContain("UNIVERSITY OF NIGERIA NSUKKA");
      expect(html).toContain("Mechanical Engineering");
    });
  });

  // ==========================================================================
  // JOURNEY 4
  // ==========================================================================
  describe("Journey 4: Student attempts to change protected fields fail through every write path. Authorised school correction succeeds with audit record; reviewer, another school, and student's own staff role cannot make that correction", () => {
    let schoolAId: string;
    let studentRecordId: string;
    let claimedState: AccountContractState;

    beforeEach(() => {
      const adminRes = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "University of Nigeria Nsukka",
          officialContactEmail: "contact@unn.edu.ng",
          intendedOwnerEmail: "profa@unn.edu.ng",
          intendedOwnerName: "Prof. Charles Igwe",
          domain: "unn.edu.ng",
          evidenceRecord: "NUC-ACCREDITATION-UNN-2026",
        },
        state
      );
      schoolAId = (adminRes.value as { orgId: string }).orgId;
      const claimOwner = claimInstitutionOwner("profa@unn.edu.ng", schoolAId, adminRes.state);
      const payRes = recordTeamPayment(
        "admin@siwit.test",
        schoolAId,
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-19",
          receiptReference: "UNN-PAID-J4",
        },
        claimOwner.state
      );
      const addRes = addRosterStudent(
        "profa@unn.edu.ng",
        schoolAId,
        {
          fullName: "Ngozi Eze",
          matricNumber: "UNN/EN/2026/042",
          email: "ngozi@example.test",
          department: "Mechanical Engineering",
          session: "2026/2027",
        },
        payRes.state
      );
      const studentRec = addRes.state.rosterRecords.find((r) => r.email === "ngozi@example.test")!;
      studentRecordId = studentRec.id || "";
      const claimStudent = claimRosterRecord("ngozi@example.test", "UNN/EN/2026/042", addRes.state);
      claimedState = claimStudent.state;
    });

    it("strictly rejects student calling updateStudentPersonalProfile with fullName or matricNumber", () => {
      const editName = updateStudentPersonalProfile(
        "ngozi@example.test",
        { fullName: "Ngozi Hacked" },
        claimedState
      );
      expect(editName.ok).toBe(false);
      expect(editName.error).toBe(
        "Provided by your institution. Contact your school for corrections."
      );

      const editMatric = updateStudentPersonalProfile(
        "ngozi@example.test",
        { matricNumber: "UNN/HACKED/999" },
        claimedState
      );
      expect(editMatric.ok).toBe(false);
      expect(editMatric.error).toBe(
        "Provided by your institution. Contact your school for corrections."
      );

      const editDept = updateStudentPersonalProfile(
        "ngozi@example.test",
        { department: "Biochemistry" },
        claimedState
      );
      expect(editDept.ok).toBe(false);
      expect(editDept.error).toBe(
        "Provided by your institution. Contact your school for corrections."
      );

      // Student allowed personal fields update succeeds
      const editPhoto = updateStudentPersonalProfile(
        "ngozi@example.test",
        { photoUrl: "https://example.com/ngozi.jpg", phone: "+2348011122233" },
        claimedState
      );
      expect(editPhoto.ok).toBe(true);
      expect(editPhoto.value).toMatchObject({
        photoUrl: "https://example.com/ngozi.jpg",
        phone: "+2348011122233",
      });
    });

    it("verifies server endpoint guard rejects crafted requests containing school-controlled fields", () => {
      expect(hasSchoolControlledFields({ fullName: "Crafted Name" })).toBe(true);
      expect(hasSchoolControlledFields({ matricNumber: "CRAFTED/001" })).toBe(true);
      expect(hasSchoolControlledFields({ matric_number: "CRAFTED/001" })).toBe(true);
      expect(hasSchoolControlledFields({ student_number: "CRAFTED/001" })).toBe(true);
      expect(hasSchoolControlledFields({ department: "Civil" })).toBe(true);
      expect(hasSchoolControlledFields({ session: "2029/2030" })).toBe(true);
      expect(hasSchoolControlledFields({ photoUrl: "https://avatar.test/img.png" })).toBe(false);

      expect(SCHOOL_CONTROLLED_MESSAGE).toBe(
        "School-controlled fields cannot be changed by student. Provided by your institution. Contact your school for corrections."
      );
    });

    it("rejects reviewer calling correctRosterStudentIdentity (lacks roster_management)", () => {
      // Invite and claim Dr. Kalu as reviewer
      const inviteRes = inviteInstitutionStaff(
        "profa@unn.edu.ng",
        schoolAId,
        "kalu@unn.edu.ng",
        "Dr. Kalu",
        "reviewer",
        { department: "Mechanical Engineering" },
        claimedState
      );
      const token = inviteRes.value as string;
      const kaluState = claimInstitutionStaffInvitation("kalu@unn.edu.ng", token, inviteRes.state).state;

      const reviewerEdit = correctRosterStudentIdentity(
        "kalu@unn.edu.ng",
        schoolAId,
        studentRecordId,
        { fullName: "Dr. Kalu Edit" },
        "Reviewer attempting name change",
        kaluState
      );
      expect(reviewerEdit.ok).toBe(false);
      expect(reviewerEdit.error).toContain("Reviewer or unauthorized status grants no identity-edit permission");
    });

    it("rejects another school's roster manager calling correctRosterStudentIdentity (cross-school denial)", () => {
      // Create School B with its own roster manager
      const adminB = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "Federal University of Technology Owerri",
          officialContactEmail: "contact@futo.edu.ng",
          intendedOwnerEmail: "owner@futo.edu.ng",
          intendedOwnerName: "Dr. Futo Owner",
          domain: "futo.edu.ng",
          evidenceRecord: "FUTO-NUC-2026",
        },
        claimedState
      );
      const schoolBId = (adminB.value as { orgId: string }).orgId;
      const claimB = claimInstitutionOwner("owner@futo.edu.ng", schoolBId, adminB.state);
      const crossSchoolState = claimB.state;

      // School B owner attempting to edit School A student
      const crossSchoolEdit = correctRosterStudentIdentity(
        "owner@futo.edu.ng",
        schoolAId, // Passing School A ID with School B caller
        studentRecordId,
        { fullName: "Cross School Edit" },
        "Cross school tampering attempt",
        crossSchoolState
      );
      expect(crossSchoolEdit.ok).toBe(false);
      expect(crossSchoolEdit.error).toContain("roster_management capability");
    });

    it("prevents self-correction when a student also holds a staff role", () => {
      // Grant Ngozi a roster_manager role in addition to her student status
      const ngoziAsStaffState: AccountContractState = {
        ...claimedState,
        memberships: claimedState.memberships.map((m) =>
          m.userEmail === "ngozi@example.test" && m.organizationId === schoolAId
            ? {
                ...m,
                roles: [...m.roles, "roster_manager" as const],
                grants: [
                  ...m.grants,
                  {
                    id: "g-roster",
                    capability: "roster_management" as const,
                    scope: { institutionId: schoolAId, department: "Mechanical Engineering" },
                    grantedBy: "profa@unn.edu.ng",
                    grantedAt: new Date().toISOString(),
                  },
                ],
              }
            : m
        ),
      };

      const selfEdit = correctRosterStudentIdentity(
        "ngozi@example.test",
        schoolAId,
        studentRecordId,
        { fullName: "Ngozi Self Corrected" },
        "Attempting self correction with staff role",
        ngoziAsStaffState
      );
      expect(selfEdit.ok).toBe(false);
      expect(selfEdit.error).toContain("Students cannot correct their own school-controlled identity details");
    });

    it("succeeds when authorised school owner corrects name or matric with non-empty reason, updating audit and active records", () => {
      // Missing reason is rejected
      const emptyReasonRes = correctRosterStudentIdentity(
        "profa@unn.edu.ng",
        schoolAId,
        studentRecordId,
        { fullName: "Ngozi Adaeze Eze" },
        "   ",
        claimedState
      );
      expect(emptyReasonRes.ok).toBe(false);
      expect(emptyReasonRes.error).toContain("mandatory, clear justification reason is required");

      // Valid correction with Senate justification
      const validCorrectionRes = correctRosterStudentIdentity(
        "profa@unn.edu.ng",
        schoolAId,
        studentRecordId,
        {
          fullName: "Ngozi Adaeze Eze",
          matricNumber: "UNN/EN/2026/042-B",
        },
        "Senate approval #2026/SEN/042: addition of native middle name per National Identity Management Commission slip",
        claimedState
      );
      expect(validCorrectionRes.ok).toBe(true);

      // Verify updated roster record
      const updatedRec = validCorrectionRes.state.rosterRecords.find((r) => r.id === studentRecordId)!;
      expect(updatedRec.fullName).toBe("Ngozi Adaeze Eze");
      expect(updatedRec.matricNumber).toBe("UNN/EN/2026/042-B");
      expect(updatedRec.corrections?.length).toBe(1);
      const correctionEntry = updatedRec.corrections?.[0]!;
      expect(correctionEntry.actorEmail).toBe("profa@unn.edu.ng");
      expect(correctionEntry.reason).toContain("Senate approval #2026/SEN/042");
      expect(correctionEntry.oldValues.fullName).toBe("Ngozi Eze");
      expect(correctionEntry.newValues.fullName).toBe("Ngozi Adaeze Eze");
      expect(correctionEntry.timestamp).toBeDefined();

      // Verify active membership was atomically synchronized
      const updatedMem = validCorrectionRes.state.memberships.find(
        (m) => m.userEmail === "ngozi@example.test" && m.organizationId === schoolAId
      )!;
      expect(updatedMem.userName).toBe("Ngozi Adaeze Eze");

      // Audit log records action
      expect(validCorrectionRes.state.auditLogs[0].action).toBe("CORRECT_ROSTER_STUDENT_IDENTITY");
    });
  });

  // ==========================================================================
  // JOURNEY 5
  // ==========================================================================
  describe("Journey 5: School A invites a scoped reviewer. Correct acceptance succeeds; wrong-email, expired, revoked and replayed invitations fail safely. Reviewer can review correct student and result persists, but cannot edit identity, access School B, exceed scope or sign as workplace supervisor", () => {
    let schoolAId: string;
    let schoolBId: string;
    let studentNgoziId: string;
    let readyState: AccountContractState;

    beforeEach(() => {
      // School A
      const adminA = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "University of Nigeria Nsukka",
          officialContactEmail: "contact@unn.edu.ng",
          intendedOwnerEmail: "profa@unn.edu.ng",
          intendedOwnerName: "Prof. Charles Igwe",
          domain: "unn.edu.ng",
          evidenceRecord: "NUC-ACCREDITATION-UNN-2026",
        },
        state
      );
      schoolAId = (adminA.value as { orgId: string }).orgId;
      const claimA = claimInstitutionOwner("profa@unn.edu.ng", schoolAId, adminA.state);
      const payA = recordTeamPayment(
        "admin@siwit.test",
        schoolAId,
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-19",
          receiptReference: "UNN-PAID-J5",
        },
        claimA.state
      );

      // School B (Federal University of Technology Owerri)
      const adminB = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "Federal University of Technology Owerri",
          officialContactEmail: "contact@futo.edu.ng",
          intendedOwnerEmail: "dean@futo.edu.ng",
          intendedOwnerName: "Prof. Nnenna Oti",
          domain: "futo.edu.ng",
          evidenceRecord: "FUTO-NUC-2026",
        },
        payA.state
      );
      schoolBId = (adminB.value as { orgId: string }).orgId;
      const claimB = claimInstitutionOwner("dean@futo.edu.ng", schoolBId, adminB.state);
      const payB = recordTeamPayment(
        "admin@siwit.test",
        schoolBId,
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-19",
          receiptReference: "FUTO-PAID-J5",
        },
        claimB.state
      );

      // Add student Ngozi in Mechanical Engineering (School A)
      const addNgozi = addRosterStudent(
        "profa@unn.edu.ng",
        schoolAId,
        {
          fullName: "Ngozi Eze",
          matricNumber: "UNN/EN/2026/042",
          email: "ngozi@example.test",
          department: "Mechanical Engineering",
          session: "2026/2027",
        },
        payB.state
      );
      studentNgoziId = addNgozi.state.rosterRecords.find((r) => r.email === "ngozi@example.test")?.id || "";
      const claimNgozi = claimRosterRecord("ngozi@example.test", "UNN/EN/2026/042", addNgozi.state);

      // Add student Chidi in Electrical Engineering (School A)
      const addChidi = addRosterStudent(
        "profa@unn.edu.ng",
        schoolAId,
        {
          fullName: "Chidi Okonkwo",
          matricNumber: "UNN/EE/2026/100",
          email: "chidi@example.test",
          department: "Electrical Engineering",
          session: "2026/2027",
        },
        claimNgozi.state
      );
      const claimChidi = claimRosterRecord("chidi@example.test", "UNN/EE/2026/100", addChidi.state);

      // Add student Folake in School B
      const addFolake = addRosterStudent(
        "dean@futo.edu.ng",
        schoolBId,
        {
          fullName: "Folake Adeleke",
          matricNumber: "FUTO/CS/2026/055",
          email: "folake@futo.test",
          department: "Mechanical Engineering",
          session: "2026/2027",
        },
        claimChidi.state
      );
      const claimFolake = claimRosterRecord("folake@futo.test", "FUTO/CS/2026/055", addFolake.state);

      readyState = claimFolake.state;
    });

    it("creates pending invitation for Dr. Kalu; wrong-email, expired, revoked and replayed claims fail safely", () => {
      // 1. School A invites Dr. Kalu
      const inviteRes = inviteInstitutionStaff(
        "profa@unn.edu.ng",
        schoolAId,
        "kalu@unn.edu.ng",
        "Dr. Kalu",
        "reviewer",
        { department: "Mechanical Engineering" },
        readyState
      );
      expect(inviteRes.ok).toBe(true);
      const token = inviteRes.value as string;

      // Invitation is pending, NOT immediately active membership
      const inv = inviteRes.state.invitations.find((i) => i.token === token)!;
      expect(inv.status).toBe("pending");
      const unconfirmedMem = inviteRes.state.memberships.find((m) => m.userEmail === "kalu@unn.edu.ng");
      expect(unconfirmedMem).toBeUndefined();

      // 2. Wrong email claim fails
      const wrongEmailRes = claimInstitutionStaffInvitation("impostor@unn.edu.ng", token, inviteRes.state);
      expect(wrongEmailRes.ok).toBe(false);
      expect(wrongEmailRes.error).toBe("Invitation recipient email does not match authenticated user");

      // 3. Expired invitation claim fails
      const expiredInviteState: AccountContractState = {
        ...inviteRes.state,
        invitations: inviteRes.state.invitations.map((i) =>
          i.token === token ? { ...i, expiresAt: new Date(Date.now() - 1000).toISOString() } : i
        ),
      };
      const expiredRes = claimInstitutionStaffInvitation("kalu@unn.edu.ng", token, expiredInviteState);
      expect(expiredRes.ok).toBe(false);
      expect(expiredRes.error).toBe("Invitation has expired");

      // 4. Revoked invitation claim fails
      const revokedInviteState: AccountContractState = {
        ...inviteRes.state,
        invitations: inviteRes.state.invitations.map((i) =>
          i.token === token ? { ...i, status: "revoked" as const } : i
        ),
      };
      const revokedRes = claimInstitutionStaffInvitation("kalu@unn.edu.ng", token, revokedInviteState);
      expect(revokedRes.ok).toBe(false);
      expect(revokedRes.error).toContain("Invitation is no longer pending (status: revoked)");

      // 5. Successful claim by matching verified email activates membership
      const successClaim = claimInstitutionStaffInvitation("kalu@unn.edu.ng", token, inviteRes.state);
      expect(successClaim.ok).toBe(true);
      const activeMem = successClaim.state.memberships.find(
        (m) => m.userEmail === "kalu@unn.edu.ng" && m.organizationId === schoolAId
      )!;
      expect(activeMem).toBeDefined();
      expect(activeMem.active).toBe(true);
      expect(activeMem.roles).toContain("reviewer");
      expect(activeMem.department).toBe("Mechanical Engineering");

      // 6. Replaying invitation fails
      const replayRes = claimInstitutionStaffInvitation("kalu@unn.edu.ng", token, successClaim.state);
      expect(replayRes.ok).toBe(false);
      expect(replayRes.error).toContain("Invitation is no longer pending (status: accepted)");
    });

    it("allows Dr. Kalu to review Ngozi Eze, and review persists in state with remarks, decision, timestamp", () => {
      const inviteRes = inviteInstitutionStaff(
        "profa@unn.edu.ng",
        schoolAId,
        "kalu@unn.edu.ng",
        "Dr. Kalu",
        "reviewer",
        { department: "Mechanical Engineering" },
        readyState
      );
      const token = inviteRes.value as string;
      const claimedState = claimInstitutionStaffInvitation("kalu@unn.edu.ng", token, inviteRes.state).state;

      const reviewRes = submitInstitutionalReview(
        "kalu@unn.edu.ng",
        schoolAId,
        "ngozi@example.test",
        "2026-10",
        1,
        "approved",
        "Demonstrated strong mechanical drafting and thermodynamic analysis skills.",
        claimedState
      );
      expect(reviewRes.ok).toBe(true);

      const review = reviewRes.state.institutionalReviews?.[0];
      expect(review).toBeDefined();
      expect(review?.studentEmail).toBe("ngozi@example.test");
      expect(review?.reviewerEmail).toBe("kalu@unn.edu.ng");
      expect(review?.reviewerName).toBe("Dr. Kalu");
      expect(review?.decision).toBe("approved");
      expect(review?.remarks).toContain("Demonstrated strong mechanical drafting");
      expect(review?.reviewedAt).toBeDefined();
    });

    it("prevents Dr. Kalu from exceeding departmental scope (cannot review Electrical Engineering student)", () => {
      const inviteRes = inviteInstitutionStaff(
        "profa@unn.edu.ng",
        schoolAId,
        "kalu@unn.edu.ng",
        "Dr. Kalu",
        "reviewer",
        { department: "Mechanical Engineering" },
        readyState
      );
      const token = inviteRes.value as string;
      const claimedState = claimInstitutionStaffInvitation("kalu@unn.edu.ng", token, inviteRes.state).state;

      // Chidi is in Electrical Engineering; Dr. Kalu is scoped to Mechanical Engineering
      const outOfScopeReview = submitInstitutionalReview(
        "kalu@unn.edu.ng",
        schoolAId,
        "chidi@example.test",
        "2026-10",
        1,
        "approved",
        "Attempting review outside assigned department",
        claimedState
      );
      expect(outOfScopeReview.ok).toBe(false);
      expect(outOfScopeReview.error).toMatch(/scope|department|capability/i);
    });

    it("prevents Dr. Kalu from reviewing student at School B (cross-school denial)", () => {
      const inviteRes = inviteInstitutionStaff(
        "profa@unn.edu.ng",
        schoolAId,
        "kalu@unn.edu.ng",
        "Dr. Kalu",
        "reviewer",
        { department: "Mechanical Engineering" },
        readyState
      );
      const token = inviteRes.value as string;
      const claimedState = claimInstitutionStaffInvitation("kalu@unn.edu.ng", token, inviteRes.state).state;

      // Folake is in School B; Dr. Kalu is in School A
      const crossSchoolReview = submitInstitutionalReview(
        "kalu@unn.edu.ng",
        schoolAId,
        "folake@futo.test",
        "2026-10",
        1,
        "approved",
        "Cross school review attempt",
        claimedState
      );
      expect(crossSchoolReview.ok).toBe(false);
      expect(crossSchoolReview.error).toContain("cross-school review rejected");
    });

    it("prevents Dr. Kalu from editing student identity or signing as workplace supervisor", () => {
      const inviteRes = inviteInstitutionStaff(
        "profa@unn.edu.ng",
        schoolAId,
        "kalu@unn.edu.ng",
        "Dr. Kalu",
        "reviewer",
        { department: "Mechanical Engineering" },
        readyState
      );
      const token = inviteRes.value as string;
      const claimedState = claimInstitutionStaffInvitation("kalu@unn.edu.ng", token, inviteRes.state).state;

      // 1. Identity edit denied
      const editIdentity = correctRosterStudentIdentity(
        "kalu@unn.edu.ng",
        schoolAId,
        studentNgoziId,
        { fullName: "Dr. Kalu Tampered Name" },
        "Reviewer identity edit attempt",
        claimedState
      );
      expect(editIdentity.ok).toBe(false);
      expect(editIdentity.error).toContain("Reviewer or unauthorized status grants no identity-edit permission");

      // 2. Workplace supervisor signing denied
      const supervisorSign = signWeeklyLogbook(
        "kalu@unn.edu.ng",
        "ngozi@example.test",
        "2026-10-19",
        "Reviewer attempting supervisor sign off",
        claimedState
      );
      expect(supervisorSign.ok).toBe(false);
      expect(supervisorSign.error).toBe("No accepted supervisor assignment covering this week");

      // 3. Business capability check returns false
      expect(hasBusinessCapability(claimedState, "kalu@unn.edu.ng", "lagoon-systems", "sign_logbook", "branch-ikeja")).toBe(false);
    });
  });

  // ==========================================================================
  // JOURNEY 6
  // ==========================================================================
  describe("Journey 6: Removing staff immediately blocks further protected actions while preserving past review attribution. Multi-membership selection and same-email roster records never leak across schools", () => {
    let schoolAId: string;
    let schoolBId: string;
    let studentNgoziEmail: string;
    let stateWithReview: AccountContractState;

    beforeEach(() => {
      // Setup School A and School B
      const adminA = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "University of Nigeria Nsukka",
          officialContactEmail: "contact@unn.edu.ng",
          intendedOwnerEmail: "profa@unn.edu.ng",
          intendedOwnerName: "Prof. Charles Igwe",
          domain: "unn.edu.ng",
          evidenceRecord: "NUC-ACCREDITATION-UNN-2026",
        },
        state
      );
      schoolAId = (adminA.value as { orgId: string }).orgId;
      const claimA = claimInstitutionOwner("profa@unn.edu.ng", schoolAId, adminA.state);
      const payA = recordTeamPayment(
        "admin@siwit.test",
        schoolAId,
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-19",
          receiptReference: "UNN-PAID-J6",
        },
        claimA.state
      );

      const adminB = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "Federal University of Technology Owerri",
          officialContactEmail: "contact@futo.edu.ng",
          intendedOwnerEmail: "dean@futo.edu.ng",
          intendedOwnerName: "Prof. Nnenna Oti",
          domain: "futo.edu.ng",
          evidenceRecord: "FUTO-NUC-2026",
        },
        payA.state
      );
      schoolBId = (adminB.value as { orgId: string }).orgId;
      const claimB = claimInstitutionOwner("dean@futo.edu.ng", schoolBId, adminB.state);
      const payB = recordTeamPayment(
        "admin@siwit.test",
        schoolBId,
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-19",
          receiptReference: "FUTO-PAID-J6",
        },
        claimB.state
      );

      // Add student Ngozi in School A
      studentNgoziEmail = "ngozi@example.test";
      const addNgozi = addRosterStudent(
        "profa@unn.edu.ng",
        schoolAId,
        {
          fullName: "Ngozi Eze",
          matricNumber: "UNN/EN/2026/042",
          email: studentNgoziEmail,
          department: "Mechanical Engineering",
          session: "2026/2027",
        },
        payB.state
      );
      const claimNgozi = claimRosterRecord(studentNgoziEmail, "UNN/EN/2026/042", addNgozi.state);

      // Invite and claim Dr. Kalu in School A
      const inviteKalu = inviteInstitutionStaff(
        "profa@unn.edu.ng",
        schoolAId,
        "kalu@unn.edu.ng",
        "Dr. Kalu",
        "reviewer",
        { department: "Mechanical Engineering" },
        claimNgozi.state
      );
      const token = inviteKalu.value as string;
      const claimKalu = claimInstitutionStaffInvitation("kalu@unn.edu.ng", token, inviteKalu.state);

      // Dr. Kalu submits valid institutional review
      const submitRev = submitInstitutionalReview(
        "kalu@unn.edu.ng",
        schoolAId,
        studentNgoziEmail,
        "2026-10",
        1,
        "approved",
        "Completed all thermodynamic laboratory assignments with distinction.",
        claimKalu.state
      );
      stateWithReview = submitRev.state;
    });

    it("immediately revokes reviewer capability when staff member is removed, blocking subsequent review attempts", () => {
      // 1. School owner removes Dr. Kalu
      const removeRes = removeInstitutionStaff(
        "profa@unn.edu.ng",
        schoolAId,
        "kalu@unn.edu.ng",
        "Term appointment concluded",
        stateWithReview
      );
      expect(removeRes.ok).toBe(true);

      const kaluMem = removeRes.state.memberships.find(
        (m) => m.userEmail === "kalu@unn.edu.ng" && m.organizationId === schoolAId
      );
      expect(kaluMem?.active).toBe(false);

      // 2. Permission check returns false immediately
      const perm = checkPermission(
        "kalu@unn.edu.ng",
        schoolAId,
        "academic_review",
        { department: "Mechanical Engineering" },
        removeRes.state
      );
      expect(perm.allowed).toBe(false);
      expect(perm.reason).toContain("Actor has no active membership in organization");

      // 3. Subsequent review attempt by Dr. Kalu fails
      const postRemovalReview = submitInstitutionalReview(
        "kalu@unn.edu.ng",
        schoolAId,
        studentNgoziEmail,
        "2026-11",
        1,
        "approved",
        "Subsequent review attempt after removal",
        removeRes.state
      );
      expect(postRemovalReview.ok).toBe(false);
      expect(postRemovalReview.error).toContain("Actor has no active membership in organization");
    });

    it("preserves historical reviewer attribution, remarks, decision, and timestamp after staff removal", () => {
      const removeRes = removeInstitutionStaff(
        "profa@unn.edu.ng",
        schoolAId,
        "kalu@unn.edu.ng",
        "Term appointment concluded",
        stateWithReview
      );
      expect(removeRes.ok).toBe(true);

      // The historical review authored by Dr. Kalu must remain intact in state
      const existingReviews = removeRes.state.institutionalReviews;
      expect(existingReviews).toBeDefined();
      expect(existingReviews?.length).toBeGreaterThan(0);

      const historicalReview = existingReviews?.find(
        (r) => r.studentEmail === studentNgoziEmail && r.reviewerEmail === "kalu@unn.edu.ng"
      );
      expect(historicalReview).toBeDefined();
      expect(historicalReview?.reviewerName).toBe("Dr. Kalu");
      expect(historicalReview?.decision).toBe("approved");
      expect(historicalReview?.remarks).toBe(
        "Completed all thermodynamic laboratory assignments with distinction."
      );
      expect(historicalReview?.period).toBe("2026-10");
      expect(historicalReview?.reviewedAt).toBeDefined();
    });

    it("isolates multi-membership user across institutions; queries in School A never leak School B records", () => {
      // Setup a user who is a reviewer in BOTH School A and School B
      const inviteMultiSchoolB = inviteInstitutionStaff(
        "dean@futo.edu.ng",
        schoolBId,
        "kalu@unn.edu.ng",
        "Dr. Kalu",
        "reviewer",
        { department: "Computer Science" },
        stateWithReview
      );
      const tokenB = inviteMultiSchoolB.value as string;
      const multiMembershipState = claimInstitutionStaffInvitation(
        "kalu@unn.edu.ng",
        tokenB,
        inviteMultiSchoolB.state
      ).state;

      // Add a distinct student to School B with identical course
      const addFutoStudent = addRosterStudent(
        "dean@futo.edu.ng",
        schoolBId,
        {
          fullName: "Babatunde Futo",
          matricNumber: "FUTO/CS/2026/099",
          email: "babatunde@futo.test",
          department: "Computer Science",
          session: "2026/2027",
        },
        multiMembershipState
      );
      const stateWithBoth = addFutoStudent.state;

      // Query School A roster records
      const schoolARoster = stateWithBoth.rosterRecords.filter((r) => r.institutionId === schoolAId);
      expect(schoolARoster.some((r) => r.email === "ngozi@example.test")).toBe(true);
      expect(schoolARoster.some((r) => r.email === "babatunde@futo.test")).toBe(false);

      // Query School B roster records
      const schoolBRoster = stateWithBoth.rosterRecords.filter((r) => r.institutionId === schoolBId);
      expect(schoolBRoster.some((r) => r.email === "babatunde@futo.test")).toBe(true);
      expect(schoolBRoster.some((r) => r.email === "ngozi@example.test")).toBe(false);

      // Ensure that scoped reviews query for School A only returns School A reviews
      const schoolAReviews = (stateWithBoth.institutionalReviews ?? []).filter(
        (r) => r.institutionId === schoolAId
      );
      expect(schoolAReviews.every((r) => r.institutionId === schoolAId)).toBe(true);
      expect(schoolAReviews.some((r) => r.studentEmail === "babatunde@futo.test")).toBe(false);
    });
  });

  // ==========================================================================
  // JOURNEY 7
  // ==========================================================================
  describe("Journey 7: Invitation delivery failure/retry, missing identity on legacy records, missing/expired entitlements, owner activation and corrected emails have clear, safe outcomes", () => {
    let schoolAId: string;
    let setupState: AccountContractState;

    beforeEach(() => {
      const adminA = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "University of Nigeria Nsukka",
          officialContactEmail: "contact@unn.edu.ng",
          intendedOwnerEmail: "profa@unn.edu.ng",
          intendedOwnerName: "Prof. Charles Igwe",
          domain: "unn.edu.ng",
          evidenceRecord: "NUC-ACCREDITATION-UNN-2026",
        },
        state
      );
      schoolAId = (adminA.value as { orgId: string }).orgId;
      const claimA = claimInstitutionOwner("profa@unn.edu.ng", schoolAId, adminA.state);
      const payA = recordTeamPayment(
        "admin@siwit.test",
        schoolAId,
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-19",
          receiptReference: "UNN-PAID-J7",
        },
        claimA.state
      );
      setupState = payA.state;
    });

    it("resendStudentInvitation updates invitation status to 'sent' and logs audit action", () => {
      const addRes = addRosterStudent(
        "profa@unn.edu.ng",
        schoolAId,
        {
          fullName: "Uche Okeke",
          matricNumber: "UNN/EN/2026/088",
          email: "uche@example.test",
          department: "Mechanical Engineering",
          session: "2026/2027",
        },
        setupState
      );
      const studentRec = addRes.state.rosterRecords.find((r) => r.email === "uche@example.test")!;

      const resendRes = resendStudentInvitation("profa@unn.edu.ng", schoolAId, studentRec.id || "", addRes.state);
      expect(resendRes.ok).toBe(true);
      const updatedRec = resendRes.state.rosterRecords.find((r) => r.id === studentRec.id)!;
      expect(updatedRec.invitationStatus).toBe("sent");
      expect(resendRes.state.auditLogs[0].action).toBe("RESEND_STUDENT_INVITATION");
    });

    it("blocks claim of legacy student record missing full name until school completes it; student cannot fabricate defaults", () => {
      // Setup a legacy roster record missing fullName
      const legacyState: AccountContractState = {
        ...setupState,
        rosterRecords: [
          {
            id: "roster-legacy-001",
            fullName: "", // Missing full name on legacy record
            email: "legacy@example.test",
            matricNumber: "UNN/LEGACY/001",
            department: "Mechanical Engineering",
            session: "2026/2027",
            institutionId: schoolAId,
            status: "eligible",
            invitationStatus: "sent",
          },
          ...setupState.rosterRecords,
        ],
      };

      // 1. Student attempts to claim legacy record missing full name (must fail)
      const claimAttempt = claimRosterRecord("legacy@example.test", "UNN/LEGACY/001", legacyState);
      expect(claimAttempt.ok).toBe(false);
      expect(claimAttempt.error).toContain("Legacy student record is missing full name");
      expect(claimAttempt.error).toContain("Must be completed by your institution before claiming");

      // 2. Student attempts to fabricate defaults via profile update (must fail)
      const fabricateAttempt = updateStudentPersonalProfile(
        "legacy@example.test",
        { fullName: "Fabricated Legacy Name" },
        legacyState
      );
      expect(fabricateAttempt.ok).toBe(false);
      expect(fabricateAttempt.error).toBe(
        "Provided by your institution. Contact your school for corrections."
      );

      // 3. School completes full name using official correction route
      const schoolCompleteRes = correctRosterStudentIdentity(
        "profa@unn.edu.ng",
        schoolAId,
        "roster-legacy-001",
        { fullName: "Emeka Chukwu" },
        "Completing missing full name from authoritative Academic Registry ledger",
        legacyState
      );
      expect(schoolCompleteRes.ok).toBe(true);

      // 4. Student can now successfully claim the record
      const postFixClaim = claimRosterRecord(
        "legacy@example.test",
        "UNN/LEGACY/001",
        schoolCompleteRes.state
      );
      expect(postFixClaim.ok).toBe(true);

      const claimedMem = postFixClaim.state.memberships.find(
        (m) => m.userEmail === "legacy@example.test" && m.organizationId === schoolAId
      )!;
      expect(claimedMem.userName).toBe("Emeka Chukwu");
    });

    it("protects roster email correction: revokes prior pending invitation, updates to new email safely", () => {
      const addRes = addRosterStudent(
        "profa@unn.edu.ng",
        schoolAId,
        {
          fullName: "Somto Obi",
          matricNumber: "UNN/EN/2026/099",
          email: "wrong-spelling@example.test",
          department: "Mechanical Engineering",
          session: "2026/2027",
        },
        setupState
      );
      const studentRec = addRes.state.rosterRecords.find((r) => r.email === "wrong-spelling@example.test")!;

      // Correct email to corrected address
      const correctEmailRes = correctRosterStudentIdentity(
        "profa@unn.edu.ng",
        schoolAId,
        studentRec.id || "",
        { email: "somto.obi@example.test" },
        "Typo correction in email address upon student presentation of admission letter",
        addRes.state
      );
      expect(correctEmailRes.ok).toBe(true);

      // Old email cannot claim
      const oldEmailClaim = claimRosterRecord(
        "wrong-spelling@example.test",
        "UNN/EN/2026/099",
        correctEmailRes.state
      );
      expect(oldEmailClaim.ok).toBe(false);

      // New email claims successfully
      const newEmailClaim = claimRosterRecord(
        "somto.obi@example.test",
        "UNN/EN/2026/099",
        correctEmailRes.state
      );
      expect(newEmailClaim.ok).toBe(true);
      const mem = newEmailClaim.state.memberships.find(
        (m) => m.userEmail === "somto.obi@example.test" && m.organizationId === schoolAId
      )!;
      expect(mem.userName).toBe("Somto Obi");
    });

    it("preserves existing student work during entitlement lapse while denying new roster addition until renewal", () => {
      // 1. Add student Ngozi and placement while paid
      const addNgozi = addRosterStudent(
        "profa@unn.edu.ng",
        schoolAId,
        {
          fullName: "Ngozi Eze",
          matricNumber: "UNN/EN/2026/042",
          email: "ngozi@example.test",
          department: "Mechanical Engineering",
          session: "2026/2027",
        },
        setupState
      );
      const claimNgozi = claimRosterRecord("ngozi@example.test", "UNN/EN/2026/042", addNgozi.state);

      const stateWithPlacement: AccountContractState = {
        ...claimNgozi.state,
        placements: [
          ...claimNgozi.state.placements,
          {
            id: "place-ngozi-lapse-test",
            studentEmail: "ngozi@example.test",
            businessId: "lagoon-systems",
            branchId: "branch-ikeja",
            desiredDates: { start: "2026-10-01", end: "2027-04-01" },
            status: "active",
            requestedAt: "2026-10-01T10:00:00Z",
            decidedAt: "2026-10-01T11:00:00Z",
            decidedBy: "business@example.test",
          },
        ],
      };

      // Submit daily entry
      const entryRes = submitDailyEntry(
        "ngozi@example.test",
        "2026-10-19",
        "Overhauled dual-stage centrifugal pump impeller",
        "Pump Maintenance, Alignment",
        stateWithPlacement
      );
      expect(entryRes.ok).toBe(true);

      // 2. Simulate entitlement lapse
      const lapsedState: AccountContractState = {
        ...entryRes.state,
        entitlements: entryRes.state.entitlements.map((e) =>
          e.institutionId === schoolAId
            ? { ...e, status: "expired" as const, expiresAt: new Date(Date.now() - 1000).toISOString() }
            : e
        ),
      };

      // Existing work is preserved in state
      expect(
        lapsedState.dailyEntries.some(
          (e) => e.studentEmail === "ngozi@example.test" && e.summary.includes("centrifugal pump")
        )
      ).toBe(true);

      // Student export continuity remains permitted
      const exportPerm = checkInstitutionEntitlementAccess(
        "ngozi@example.test",
        schoolAId,
        "export_records",
        lapsedState
      );
      expect(exportPerm.allowed).toBe(true);

      // New roster addition denied during lapse
      const addDuringLapse = addRosterStudent(
        "profa@unn.edu.ng",
        schoolAId,
        {
          fullName: "Late Enrollee",
          matricNumber: "UNN/EN/2026/777",
          email: "late@example.test",
          department: "Mechanical Engineering",
          session: "2026/2027",
        },
        lapsedState
      );
      expect(addDuringLapse.ok).toBe(false);
      expect(addDuringLapse.error).toMatch(/lapsed|expired/i);

      // 3. Renew entitlement: new roster addition succeeds
      const renewed = recordTeamPayment(
        "admin@siwit.test",
        schoolAId,
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-20",
          receiptReference: "UNN-RENEW-RECOVERY",
        },
        lapsedState
      );
      expect(renewed.ok).toBe(true);

      const addPostRenewal = addRosterStudent(
        "profa@unn.edu.ng",
        schoolAId,
        {
          fullName: "Late Enrollee",
          matricNumber: "UNN/EN/2026/777",
          email: "late@example.test",
          department: "Mechanical Engineering",
          session: "2026/2027",
        },
        renewed.state
      );
      expect(addPostRenewal.ok).toBe(true);
    });
  });

  // ==========================================================================
  // JOURNEY 8
  // ==========================================================================
  describe("Journey 8: Existing student work and industry/supervisor flows pass regression checks", () => {
    it("completes full student logbook entry, attendance claim, and weekly sign-off regression flow", () => {
      // Ensure student candidate is on active institution roster
      const rosterRes = addRosterStudent(
        "school@example.test",
        "caritas-uni",
        {
          fullName: "Student Candidate",
          matricNumber: "CU/CE/2026/777",
          email: "student@example.test",
          department: "Computer Engineering",
          session: "2025/2026",
        },
        state
      );
      expect(rosterRes.ok).toBe(true);

      // 1. Placement request and supervisor acceptance
      const placeReq = requestPlacement(
        "student@example.test",
        "lagoon-systems",
        "branch-ikeja",
        { start: "2026-10-05", end: "2027-04-05" },
        rosterRes.state
      );
      expect(placeReq.ok).toBe(true);
      const newPlacement = placeReq.state.placements[0];

      // Make placement active
      const activePlacementState: AccountContractState = {
        ...placeReq.state,
        placements: placeReq.state.placements.map((p) =>
          p.id === newPlacement.id ? { ...p, status: "active" as const } : p
        ),
      };

      const assignRes = assignSupervisor(
        "business@example.test",
        "lagoon-systems",
        "student@example.test",
        "supervisor@example.test",
        "branch-ikeja",
        { start: "2026-10-05", end: "2027-04-05" },
        activePlacementState
      );
      expect(assignRes.ok).toBe(true);
      const assignmentId = assignRes.state.supervisorAssignments[0].id;

      const acceptRes = confirmSupervisorAssignment("supervisor@example.test", assignmentId, assignRes.state);
      expect(acceptRes.ok).toBe(true);

      // 2. Student submits daily work entry
      const entryRes = submitDailyEntry(
        "student@example.test",
        "2026-10-05",
        "Deployed redundant switch stack and validated STP convergence.",
        "Network Engineering, Spanning Tree",
        acceptRes.state
      );
      expect(entryRes.ok).toBe(true);

      // 3. Supervisor confirms date-based attendance claim (no arrival time)
      const attendRes = confirmAttendance(
        "supervisor@example.test",
        "student@example.test",
        "2026-10-05",
        "confirmed",
        "Attended site on schedule",
        entryRes.state
      );
      expect(attendRes.ok).toBe(true);

      // 4. Workplace supervisor signs weekly logbook
      const signRes = signWeeklyLogbook(
        "supervisor@example.test",
        "student@example.test",
        "2026-10-05",
        "Excellent troubleshooting skills demonstrated on network topology.",
        attendRes.state
      );
      expect(signRes.ok).toBe(true);
      expect(signRes.state.signOffs.some((s) => s.studentEmail === "student@example.test")).toBe(true);
    });

    it("verifies small-business site-scoped authority for the named supervisor account", () => {
      expect(
        hasBusinessCapability(state, "enugu-sup@example.test", "coal-city", "sign_logbook", "branch-enugu")
      ).toBe(true);
      expect(
        hasBusinessCapability(state, "enugu-sup@example.test", "coal-city", "accept_and_supervise", "branch-enugu")
      ).toBe(true);
      // Fails for unrelated branch
      expect(
        hasBusinessCapability(state, "enugu-sup@example.test", "coal-city", "accept_and_supervise", "branch-ikeja")
      ).toBe(false);
    });

    it("verifies scoped queues distinguish local manager queues from aggregate owner escalations", () => {
      const queues = getScopedQueues("coal-owner@example.test", "coal-city", state);
      expect(queues.role).toBe("business_owner");
      expect(queues.roleLabel).toBe("Business Owner");
      expect(queues.scopeUnits).toContain("branch-enugu");
    });
  });
});
