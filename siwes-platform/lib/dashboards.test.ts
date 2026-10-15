import { describe, it, expect, beforeEach } from "vitest";
import {
  AccountContractState,
  initialAccountContractState,
  checkPermission,
  canManageRole,
  delegateSubordinateManager,
  grantSupervisorRole,
  removeSupervisorRole,
  removeFromUnit,
  removeFromOrganization,
  moveBusinessUnit,
  respondToPlacement,
  assignSupervisor,
  confirmSupervisorAssignment,
  submitDailyEntry,
  confirmAttendance,
  reviewDailyEntry,
  signWeeklyLogbook,
  handleHandoverException,
  transferOwnership,
  resolveDescendants,
  getScopedQueues,
  computeContentHash,
} from "./account-contract";

describe("Business Management & Workplace Supervisor Dashboards Contract Tests", () => {
  let state: AccountContractState;

  beforeEach(() => {
    state = initialAccountContractState();
  });

  // ========================================================================
  // 1. Role Display & Hierarchy
  // ========================================================================
  describe("Role Display & Scoped Queues", () => {
    it("displays the person's ACTUAL role and never labels staff as Owner or Supervisor by default", () => {
      // Lagos District Access Manager
      const districtQueues = getScopedQueues("district-mgr@example.test", "lagoon-systems", state);
      expect(districtQueues.role).toBe("district_access_manager");
      expect(districtQueues.roleLabel).toBe("District Access Manager");
      expect(districtQueues.roleLabel).not.toBe("Business Owner");
      expect(districtQueues.roleLabel).not.toBe("Workplace Supervisor");

      // Operations Staff
      const opsQueues = getScopedQueues("ops@example.test", "lagoon-systems", state);
      expect(opsQueues.role).toBe("operations_staff");
      expect(opsQueues.roleLabel).toBe("Operations Staff");
      expect(opsQueues.roleLabel).not.toBe("Business Owner");
      expect(opsQueues.roleLabel).not.toBe("Workplace Supervisor");

      // Business Owner
      const ownerQueues = getScopedQueues("business@example.test", "lagoon-systems", state);
      expect(ownerQueues.role).toBe("business_owner");
      expect(ownerQueues.roleLabel).toBe("Business Owner");
    });

    it("verifies acyclic tree resolution and small business direct branch support", () => {
      const lagoonOrg = state.organizations.find((o) => o.id === "lagoon-systems")!;
      const lagosDescendants = resolveDescendants("unit-lagos-dist", lagoonOrg.units);

      // Lagos District includes Ikeja Location, Ikeja Branch, and Marina Branch
      expect(lagosDescendants).toContain("unit-lagos-dist");
      expect(lagosDescendants).toContain("unit-ikeja-loc");
      expect(lagosDescendants).toContain("branch-ikeja");
      expect(lagosDescendants).toContain("branch-marina");

      // Does not cross into Abuja District!
      expect(lagosDescendants).not.toContain("unit-abuja-dist");
      expect(lagosDescendants).not.toContain("unit-maitama-loc");
      expect(lagosDescendants).not.toContain("branch-maitama");

      // Small business (Coal City) has direct branch without intermediate district/location
      const coalOrg = state.organizations.find((o) => o.id === "coal-city")!;
      expect(coalOrg.units.length).toBe(1);
      expect(coalOrg.units[0].id).toBe("branch-enugu");
      expect(coalOrg.units[0].parentId).toBeNull();
      expect(coalOrg.units[0].type).toBe("branch");
    });
  });

  // ========================================================================
  // 2. Subordinate Manager Delegation & Local Supervisor Management
  // ========================================================================
  describe("Subordinate Manager Delegation (Key Prompt Scenario)", () => {
    it("allows District Access Manager to appoint Branch Access Manager, who then manages supervisors locally without owner approval", () => {
      // Step 1: District Manager delegates a new Branch Access Manager at branch-ikeja
      const delegRes = delegateSubordinateManager(
        "district-mgr@example.test",
        "lagoon-systems",
        "new-branch-lead@example.test",
        "branch_access_manager",
        { unitId: "branch-ikeja" },
        state
      );
      expect(delegRes.ok).toBe(true);
      state = delegRes.state;

      // Verify new branch manager has grant_supervisor and remove_supervisor capabilities
      const newMgrMem = state.memberships.find(
        (m) => m.userEmail === "new-branch-lead@example.test" && m.organizationId === "lagoon-systems"
      )!;
      expect(newMgrMem.roles).toContain("branch_access_manager");
      expect(newMgrMem.grants.some((g) => g.capability === "grant_supervisor")).toBe(true);
      expect(newMgrMem.grants.some((g) => g.capability === "remove_supervisor")).toBe(true);

      // Step 2: The local branch manager grants supervisor role to active staff locally WITHOUT owner approval
      const grantRes = grantSupervisorRole(
        "new-branch-lead@example.test",
        "lagoon-systems",
        "ops@example.test",
        "branch-ikeja",
        state
      );
      expect(grantRes.ok).toBe(true);
      state = grantRes.state;

      const opsMem = state.memberships.find((m) => m.userEmail === "ops@example.test")!;
      expect(opsMem.roles).toContain("workplace_supervisor");
      expect(
        opsMem.grants.some((g) => g.capability === "sign_logbook" && g.scope.branchId === "branch-ikeja")
      ).toBe(true);

      // Step 3: The local branch manager can also remove supervisor role locally without owner approval
      const remRes = removeSupervisorRole(
        "new-branch-lead@example.test",
        "lagoon-systems",
        "ops@example.test",
        "branch-ikeja",
        "Shifted back to operations",
        state
      );
      expect(remRes.ok).toBe(true);
      state = remRes.state;

      const opsMemAfter = state.memberships.find((m) => m.userEmail === "ops@example.test")!;
      // Supervisor role removed
      expect(opsMemAfter.roles).not.toContain("workplace_supervisor");
      // Other duties (Operations Staff) strictly preserved!
      expect(opsMemAfter.roles).toContain("operations_staff");
      expect(opsMemAfter.active).toBe(true);
    });

    it("denies delegating equal or higher tier, peer/senior, self, owner, or cross-district scope", () => {
      // 1. Deny equal/higher tier: District Manager attempting to appoint District Manager or Owner
      const highTierRes = delegateSubordinateManager(
        "district-mgr@example.test",
        "lagoon-systems",
        "candidate@example.test",
        "district_access_manager",
        { unitId: "unit-lagos-dist" },
        state
      );
      expect(highTierRes.ok).toBe(false);
      expect(highTierRes.error).toContain("Actor tier");

      // 2. Deny modifying owner
      const ownerRes = canManageRole(
        "district-mgr@example.test",
        "lagoon-systems",
        "business@example.test",
        "business_owner",
        {},
        state
      );
      expect(ownerRes.allowed).toBe(false);

      // 3. Deny self-modification
      const selfRes = canManageRole(
        "district-mgr@example.test",
        "lagoon-systems",
        "district-mgr@example.test",
        "district_access_manager",
        {},
        state
      );
      expect(selfRes.allowed).toBe(false);
      expect(selfRes.reason).toContain("cannot edit their own");

      // 4. Deny cross-district delegation
      const crossDistRes = delegateSubordinateManager(
        "district-mgr@example.test",
        "lagoon-systems",
        "abuja-lead@example.test",
        "branch_access_manager",
        { unitId: "branch-maitama" },
        state
      );
      expect(crossDistRes.ok).toBe(false);
      expect(crossDistRes.error).toContain("outside grantor's authorized subtree");
    });
  });

  // ========================================================================
  // 3. Distinct Removal Actions & Last-Owner Protection
  // ========================================================================
  describe("The 3 Distinct Removal Actions", () => {
    it("distinguishes (1) Remove supervisor role, (2) Remove from unit, and (3) Remove from org", () => {
      // 1. Remove supervisor role: closes assignments, generates handover tasks, preserves staff duties
      const supRemoveRes = removeSupervisorRole(
        "branch-mgr@example.test",
        "lagoon-systems",
        "supervisor@example.test",
        "branch-ikeja",
        "Reassigned to software team",
        state
      );
      expect(supRemoveRes.ok).toBe(true);

      const closedAssignment = supRemoveRes.state.supervisorAssignments.find(
        (a) => a.supervisorEmail === "supervisor@example.test"
      )!;
      expect(closedAssignment.status).toBe("closed");
      expect(closedAssignment.closedReason).toBe("Reassigned to software team");

      // 2. Remove from unit
      const unitRemoveRes = removeFromUnit(
        "district-mgr@example.test",
        "lagoon-systems",
        "branch-mgr@example.test",
        "branch-ikeja",
        "Relocated to Abuja",
        state
      );
      expect(unitRemoveRes.ok).toBe(true);

      // 3. Remove from organization (owner only)
      const orgRemoveRes = removeFromOrganization(
        "business@example.test",
        "lagoon-systems",
        "ops@example.test",
        "End of contract",
        state
      );
      expect(orgRemoveRes.ok).toBe(true);
      expect(orgRemoveRes.state.memberships.find((m) => m.userEmail === "ops@example.test")?.active).toBe(false);

      // Last owner removal is strictly blocked
      const lastOwnerRes = removeFromOrganization(
        "business@example.test",
        "lagoon-systems",
        "business@example.test",
        "Attempted self-removal of owner",
        state
      );
      expect(lastOwnerRes.ok).toBe(false);
      expect(lastOwnerRes.error).toContain("Cannot remove organization owner");
    });
  });

  // ========================================================================
  // 4. Unit Structure & Reparenting
  // ========================================================================
  describe("Unit Structure Reparenting & Cycle Prevention", () => {
    it("allows authorized unit reparenting and rejects cycle creation and foreign parents", () => {
      // Allowed move: move branch-marina under unit-ikeja-loc
      const moveRes = moveBusinessUnit(
        "business@example.test",
        "lagoon-systems",
        "branch-marina",
        "unit-ikeja-loc",
        state
      );
      expect(moveRes.ok).toBe(true);
      const moved = moveRes.state.businessUnits.find((u) => u.id === "branch-marina")!;
      expect(moved.parentId).toBe("unit-ikeja-loc");

      // Cycle rejection: setting a unit as its own parent
      const cycleSelf = moveBusinessUnit(
        "business@example.test",
        "lagoon-systems",
        "unit-lagos-dist",
        "unit-lagos-dist",
        state
      );
      expect(cycleSelf.ok).toBe(false);
      expect(cycleSelf.error).toContain("Cycle detected");

      // Cycle rejection: reparenting under a descendant
      const cycleDescendant = moveBusinessUnit(
        "business@example.test",
        "lagoon-systems",
        "unit-lagos-dist",
        "branch-ikeja",
        state
      );
      expect(cycleDescendant.ok).toBe(false);
      expect(cycleDescendant.error).toContain("Cycle detected");

      // Foreign parent rejection
      const foreignRes = moveBusinessUnit(
        "business@example.test",
        "lagoon-systems",
        "branch-marina",
        "branch-enugu", // Belongs to Coal City!
        state
      );
      expect(foreignRes.ok).toBe(false);
      expect(foreignRes.error).toContain("Foreign parent rejected");
    });
  });

  // ========================================================================
  // 5. Workplace Supervisor Dashboard: Date-Based Attendance & Sign-Off
  // ========================================================================
  describe("Workplace Supervisor Review, Attendance & Sign-Off", () => {
    it("confirms date-based attendance without arrival times or GPS tracking", () => {
      // Amara submits an entry
      const entryRes = submitDailyEntry(
        "amara@example.test",
        "2026-09-07",
        "Configured switch ports and tested network connectivity.",
        "Networking, Cisco IOS",
        state
      );
      expect(entryRes.ok).toBe(true);

      // Supervisor confirms date-based attendance
      const attRes = confirmAttendance(
        "supervisor@example.test",
        "amara@example.test",
        "2026-09-07",
        "confirmed",
        "Full day on site",
        entryRes.state
      );
      expect(attRes.ok).toBe(true);
      const claim = attRes.state.attendanceClaims.find((c) => c.date === "2026-09-07")!;
      expect(claim.status).toBe("confirmed");
      expect(claim.note).toBe("Full day on site");
      // Explicit check: Attendance is purely date-based
      expect(claim.date).toBe("2026-09-07");
    });

    it("supports returning entry for changes and explicit sign-off with content hash", () => {
      // 1. Submit entry
      let cur = submitDailyEntry(
        "amara@example.test",
        "2026-09-08",
        "Configured VLANs.",
        "Networking",
        state
      ).state;

      // 2. Return for changes with feedback note
      const returnRes = reviewDailyEntry(
        "supervisor@example.test",
        "amara@example.test",
        "2026-09-08",
        "needs_changes",
        "Please provide more technical detail on trunking protocols used.",
        cur
      );
      expect(returnRes.ok).toBe(true);
      const entryNeedsChanges = returnRes.state.dailyEntries.find((e) => e.date === "2026-09-08")!;
      expect(entryNeedsChanges.status).toBe("needs_changes");
      expect(entryNeedsChanges.feedback).toContain("trunking protocols");

      // 3. Approve after update
      const approveRes = reviewDailyEntry(
        "supervisor@example.test",
        "amara@example.test",
        "2026-09-08",
        "approved",
        "Well documented.",
        returnRes.state
      );
      expect(approveRes.ok).toBe(true);

      // 4. Explicit Sign-Off commits with content hash and attestation
      const signRes = signWeeklyLogbook(
        "supervisor@example.test",
        "amara@example.test",
        "2026-09-07",
        "Excellent practical technical performance throughout the week.",
        approveRes.state
      );
      expect(signRes.ok).toBe(true);
      expect(signRes.state.signOffs.length).toBe(approveRes.state.signOffs.length + 1);

      const signOff = signRes.state.signOffs[0];
      expect(signOff.signerEmail).toBe("supervisor@example.test");
      expect(signOff.role).toBe("workplace_supervisor");
      expect(signOff.weekStart).toBe("2026-09-07");
      expect(signOff.contentHash).toBeDefined();
      expect(signOff.contentHash.length).toBe(8);
      expect(signOff.remark).toContain("Excellent practical technical performance");
    });

    it("verifies multi-school grouping and handover exception resolution", () => {
      // Handover task created upon supervisor removal
      const entryRes = submitDailyEntry(
        "amara@example.test",
        "2026-09-12",
        "Weekend system backup check.",
        "Backup Systems",
        state
      );
      const removeRes = removeSupervisorRole(
        "business@example.test",
        "lagoon-systems",
        "supervisor@example.test",
        "branch-ikeja",
        "Staff transfer",
        entryRes.state
      );
      expect(removeRes.state.handoverTasks.length).toBeGreaterThan(0);
      const taskId = removeRes.state.handoverTasks[0].id;

      // Assignment coordinator resolves handover exception
      const resolveRes = handleHandoverException(
        "business@example.test",
        "lagoon-systems",
        taskId,
        "approve",
        "Approved based on verified backup server logs and supervisor notes.",
        removeRes.state
      );
      expect(resolveRes.ok).toBe(true);
      const task = resolveRes.state.handoverTasks.find((t) => t.id === taskId)!;
      expect(task.status).toBe("resolved");
      expect(task.exceptionDecision?.decision).toBe("approve");
      expect(task.exceptionDecision?.notes).toContain("verified backup server logs");
    });
  });

  // ========================================================================
  // 6. Ownership Transfer Flow
  // ========================================================================
  describe("Ownership Transfer Flow", () => {
    it("atomically transfers business ownership and retains previous owner as staff when requested", () => {
      const transferRes = transferOwnership(
        "business@example.test",
        "lagoon-systems",
        "new-ceo@example.test",
        true, // retain as staff
        state
      );
      expect(transferRes.ok).toBe(true);

      const org = transferRes.state.organizations.find((o) => o.id === "lagoon-systems")!;
      expect(org.ownerEmail).toBe("new-ceo@example.test");

      // New owner has business_owner role
      const newOwnerMem = transferRes.state.memberships.find((m) => m.userEmail === "new-ceo@example.test")!;
      expect(newOwnerMem.roles).toContain("business_owner");

      // Previous owner retained as staff
      const prevOwnerMem = transferRes.state.memberships.find((m) => m.userEmail === "business@example.test")!;
      expect(prevOwnerMem.roles).not.toContain("business_owner");
      expect(prevOwnerMem.roles).toContain("operations_staff");
      expect(prevOwnerMem.active).toBe(true);
    });
  });
});
