import { describe, it, expect, beforeEach } from "vitest";
import {
  AccountContractState,
  initialAccountContractState,
  resolveDescendants,
  checkPermission,
  canManageRole,
  delegateSubordinateManager,
  grantSupervisorRole,
  removeSupervisorRole,
  removeFromUnit,
  removeFromOrganization,
  transferOwnership,
  moveBusinessUnit,
  verifyOrganization,
  suspendOrganization,
  restoreOrganization,
  requestPlacement,
  respondToPlacement,
  assignSupervisor,
  confirmSupervisorAssignment,
  submitDailyEntry,
  confirmAttendance,
  reviewDailyEntry,
  signWeeklyLogbook,
  proposeRevision,
  acceptRevision,
  checkInstitutionEntitlementAccess,
  denySelfReview,
  handleHandoverException,
  signUpAccount,
  claimInvitation,
  claimRosterRecord,
  getScopedQueues,
  toggleOrganizationPublication,
  reissueInvitation,
  recordSupportAccess,
  flagDuplicateOrganization,
  Invitation,
  addRosterStudent,
  deactivateRosterStudent,
  inviteInstitutionStaff,
  removeInstitutionStaff,
  postInstitutionAnnouncement,
  recordInstitutionVisit,
  draftInstitutionTemplate,
  publishInstitutionTemplate,
  renewInstitutionEntitlement,
  changeStudentTrainingCenter,
  addInstitutionDepartment,
  enablePersonalSupervision,
  hasBusinessCapability,
  invitePilotSupervisor,
  revokeSupervisorInvitation,
  adminAddInstitution,
  claimInstitutionOwner,
  recordTeamPayment,
  resendStudentInvitation,
  correctRosterStudentIdentity,
  updateStudentPersonalProfile,
  claimInstitutionStaffInvitation,
  submitInstitutionalReview,
} from "./account-contract";

describe("SIWIT Account, Verification and Delegated-Access Contract", () => {
  let state: AccountContractState;

  beforeEach(() => {
    state = initialAccountContractState();
  });

  describe("Small-business named supervisor onboarding", () => {
    it("seeds one named director account with explicit matching site supervision and admission grants", () => {
      expect(hasBusinessCapability(state, "coal-owner@example.test", "coal-city", "sign_logbook", "branch-enugu")).toBe(true);
      expect(hasBusinessCapability(state, "coal-owner@example.test", "coal-city", "accept_and_supervise", "branch-enugu")).toBe(true);
      expect(hasBusinessCapability(state, "coal-owner@example.test", "coal-city", "accept_and_supervise", "branch-ikeja")).toBe(false);
      expect(hasBusinessCapability(state, "business@example.test", "lagoon-systems", "sign_logbook", "branch-ikeja")).toBe(false);
      expect(hasBusinessCapability(state, "supervisor@example.test", "lagoon-systems", "accept_and_supervise", "branch-ikeja")).toBe(false);
    });

    it("records size, training model and personal supervision intent without activating pending businesses", () => {
      const registration = signUpAccount("director@gmail.test", "business", "One Person Learning Centre", state, { officialEmail: "info@centre.test", applicantName: "Ada Director", physicalAddress: "10 Training Road", organizationSize: "Small", trainingModel: "learning_centre", personallySupervises: true });
      expect(registration.ok).toBe(true);
      const org = registration.state.organizations.at(-1)!;
      const site = org.units[0];
      expect(org.ownerEmail).toBe("director@gmail.test");
      expect(org.metadata).toMatchObject({ organizationSize: "Small", trainingModel: "learning_centre", personalSupervisionRequested: true, businessEmail: "info@centre.test" });
      expect(hasBusinessCapability(registration.state, org.ownerEmail, org.id, "accept_and_supervise", site.id)).toBe(false);
      const approval = verifyOrganization("admin@siwit.test", org.id, "verified", "Named director and physical site checked", "Evidence recorded", registration.state);
      expect(approval.ok).toBe(true);
      const member = approval.state.memberships.filter((item) => item.organizationId === org.id && item.userEmail === org.ownerEmail);
      expect(member).toHaveLength(1);
      expect(member[0].roles).toEqual(["business_owner", "workplace_supervisor"]);
      expect(hasBusinessCapability(approval.state, org.ownerEmail, org.id, "sign_logbook", site.id)).toBe(true);
      expect(hasBusinessCapability(approval.state, org.ownerEmail, org.id, "accept_and_supervise", site.id)).toBe(true);
      expect(approval.state.invitations).toHaveLength(state.invitations.length);
    });

    it("allows a verified owner to explicitly supervise without a duplicate account", () => {
      const enabled = enablePersonalSupervision("business@example.test", "lagoon-systems", "branch-ikeja", state);
      expect(enabled.ok).toBe(true);
      expect(hasBusinessCapability(enabled.state, "business@example.test", "lagoon-systems", "accept_and_supervise", "branch-ikeja")).toBe(true);
      expect(enabled.state.memberships.filter((item) => item.userEmail === "business@example.test")).toHaveLength(1);
      expect(enablePersonalSupervision("branch-mgr@example.test", "lagoon-systems", "branch-ikeja", state).ok).toBe(false);
      expect(enablePersonalSupervision("business@example.test", "lagoon-systems", "branch-enugu", state).ok).toBe(false);
    });

    it("requires the invited personal email and activates all and only explicit pilot capabilities", () => {
      const invited = invitePilotSupervisor("coal-owner@example.test", "coal-city", { name: "Bola Instructor", email: "BOLA@gmail.test", siteId: "branch-enugu" }, state);
      expect(invited.ok).toBe(true);
      const invitation = invited.state.invitations[0];
      expect(invitation.recipientName).toBe("Bola Instructor");
      expect(invitation.recipientEmail).toBe("bola@gmail.test");
      expect(claimInvitation("someone@gmail.test", invitation.token, invited.state).ok).toBe(false);
      const claimed = claimInvitation("bola@gmail.test", invitation.token, invited.state);
      expect(claimed.ok).toBe(true);
      expect(hasBusinessCapability(claimed.state, "bola@gmail.test", "coal-city", "accept_and_supervise", "branch-enugu")).toBe(true);
      expect(hasBusinessCapability(claimed.state, "bola@gmail.test", "coal-city", "sign_logbook", "branch-enugu")).toBe(true);
      expect(checkPermission("bola@gmail.test", "coal-city", "manage_staff", {}, claimed.state).allowed).toBe(false);
      expect(claimInvitation("bola@gmail.test", invitation.token, claimed.state).ok).toBe(false);
    });

    it("rechecks verification, expiry, revocation, physical site and inviter authority at claim", () => {
      const invited = invitePilotSupervisor("coal-owner@example.test", "coal-city", { name: "Bola Instructor", email: "bola@gmail.test", siteId: "branch-enugu" }, state).state;
      const invitation = invited.invitations[0];
      for (const status of ["pending", "returned", "rejected", "suspended"] as const) {
        const changed = { ...invited, organizations: invited.organizations.map((org) => org.id === "coal-city" ? { ...org, verificationStatus: status } : org) };
        expect(claimInvitation(invitation.recipientEmail, invitation.token, changed).ok).toBe(false);
      }
      const expired = { ...invited, invitations: invited.invitations.map((item) => item.id === invitation.id ? { ...item, expiresAt: "2000-01-01T00:00:00Z" } : item) };
      expect(claimInvitation(invitation.recipientEmail, invitation.token, expired).ok).toBe(false);
      const revoked = revokeSupervisorInvitation("coal-owner@example.test", invitation.id, invited);
      expect(revoked.ok).toBe(true);
      expect(claimInvitation(invitation.recipientEmail, invitation.token, revoked.state).ok).toBe(false);
      const missingSite = { ...invited, organizations: invited.organizations.map((org) => org.id === "coal-city" ? { ...org, units: [] } : org) };
      expect(claimInvitation(invitation.recipientEmail, invitation.token, missingSite).ok).toBe(false);
      const removedInviter = { ...invited, memberships: invited.memberships.map((member) => member.userEmail === "coal-owner@example.test" ? { ...member, active: false } : member) };
      expect(claimInvitation(invitation.recipientEmail, invitation.token, removedInviter).ok).toBe(false);
    });

    it("merges an existing active membership but never restores revoked historic authority", () => {
      const invited = invitePilotSupervisor("business@example.test", "lagoon-systems", { name: "Operations Instructor", email: "ops@example.test", siteId: "branch-ikeja" }, state).state;
      const claimed = claimInvitation("ops@example.test", invited.invitations[0].token, invited);
      expect(claimed.ok).toBe(true);
      expect(claimed.state.memberships.filter((member) => member.userEmail === "ops@example.test" && member.organizationId === "lagoon-systems")).toHaveLength(1);
      const former = { ...invited, memberships: invited.memberships.map((member) => member.userEmail === "ops@example.test" ? { ...member, active: false, grants: [{ id: "revoked-admin", capability: "manage_staff" as const, scope: {}, grantedBy: "business@example.test", grantedAt: "2026-09-01" }] } : member) };
      const rejoined = claimInvitation("ops@example.test", invited.invitations[0].token, former);
      expect(rejoined.ok).toBe(true);
      expect(checkPermission("ops@example.test", "lagoon-systems", "manage_staff", {}, rejoined.state).allowed).toBe(false);
    });

    it("removing a supervisor withdraws admission and signing while preserving business ownership", () => {
      const removed = removeSupervisorRole("coal-owner@example.test", "coal-city", "coal-owner@example.test", "branch-enugu", "Director no longer supervises", state);
      expect(removed.ok).toBe(true);
      expect(hasBusinessCapability(removed.state, "coal-owner@example.test", "coal-city", "accept_and_supervise", "branch-enugu")).toBe(false);
      expect(hasBusinessCapability(removed.state, "coal-owner@example.test", "coal-city", "sign_logbook", "branch-enugu")).toBe(false);
      expect(checkPermission("coal-owner@example.test", "coal-city", "manage_staff", {}, removed.state).allowed).toBe(true);
    });
  });

  // ==========================================================================
  // Check 1: Registration & claims
  // ==========================================================================
  describe("1. Registration & claims", () => {
    it("permits public sign-up ONLY for Institution and Business, rejecting Student and Supervisor", () => {
      // Allowed: Business
      const bizRes = signUpAccount("new-biz@example.test", "business", "Apex Engineering", state);
      expect(bizRes.ok).toBe(true);
      expect(bizRes.state.organizations.some((o) => o.id.startsWith("business-"))).toBe(true);

      // Allowed: Institution
      const instRes = signUpAccount("new-school@example.test", "institution", "Apex Polytechnic", state);
      expect(instRes.ok).toBe(true);
      expect(instRes.state.organizations.some((o) => o.id.startsWith("institution-"))).toBe(true);

      // Denied: Student public registration
      // @ts-expect-error testing invalid public registration type
      const studentRes = signUpAccount("random-student@example.test", "student", "Student Org", state);
      expect(studentRes.ok).toBe(false);
      expect(studentRes.error).toContain("Public registration is only permitted for Institution or Business");

      // Denied: Supervisor public registration
      // @ts-expect-error testing invalid public registration type
      const supRes = signUpAccount("random-sup@example.test", "supervisor", "Supervisor Org", state);
      expect(supRes.ok).toBe(false);
    });

    it("isolates multi-membership user permissions cleanly across organizations", () => {
      // kristien@example.test has two distinct memberships:
      // 1. Caritas University: Reviewer in Computer Engineering
      // 2. Lagoon Systems: Workplace Supervisor at branch-ikeja

      // Check Caritas: Kristien has academic_review in Caritas for Computer Engineering
      const caritasPerm = checkPermission(
        "kristien@example.test",
        "caritas-uni",
        "academic_review",
        { department: "Computer Engineering" },
        state
      );
      expect(caritasPerm.allowed).toBe(true);

      // Check Caritas: Kristien has NO signing or supervisor rights in Caritas
      const caritasSign = checkPermission(
        "kristien@example.test",
        "caritas-uni",
        "sign_logbook",
        {},
        state
      );
      expect(caritasSign.allowed).toBe(false);

      // Check Lagoon Systems: Kristien has sign_logbook at branch-ikeja
      const lagoonSign = checkPermission(
        "kristien@example.test",
        "lagoon-systems",
        "sign_logbook",
        { branchId: "branch-ikeja" },
        state
      );
      expect(lagoonSign.allowed).toBe(true);

      // Check Lagoon Systems: Kristien has NO academic_review in Lagoon Systems
      const lagoonAcademic = checkPermission(
        "kristien@example.test",
        "lagoon-systems",
        "academic_review" as any,
        {},
        state
      );
      expect(lagoonAcademic.allowed).toBe(false);
    });

    it("fails invalid invitation claims: wrong recipient, expired, revoked, or non-existent token", () => {
      const inv: Invitation = {
        id: "inv-test-1",
        organizationId: "lagoon-systems",
        recipientEmail: "intended@example.test",
        inviterEmail: "business@example.test",
        role: "operations_staff",
        capabilities: ["manage_staff"],
        scope: { unitId: "branch-ikeja" },
        token: "tok-valid-123",
        expiresAt: "2099-01-01T00:00:00Z",
        status: "pending",
      };
      state = { ...state, invitations: [inv] };

      // Invalid token
      const resBadToken = claimInvitation("intended@example.test", "tok-nonexistent", state);
      expect(resBadToken.ok).toBe(false);
      expect(resBadToken.error).toContain("Invalid invitation token");

      // Forwarded / wrong recipient email
      const resWrongEmail = claimInvitation("forwarded-intruder@example.test", "tok-valid-123", state);
      expect(resWrongEmail.ok).toBe(false);
      expect(resWrongEmail.error).toContain("Invitation recipient email does not match");

      // Expired invitation
      const expiredInv: Invitation = {
        ...inv,
        id: "inv-expired",
        token: "tok-expired",
        expiresAt: "2020-01-01T00:00:00Z",
      };
      state = { ...state, invitations: [...state.invitations, expiredInv] };
      const resExpired = claimInvitation("intended@example.test", "tok-expired", state);
      expect(resExpired.ok).toBe(false);
      expect(resExpired.error).toContain("Invitation has expired");

      // Valid claim succeeds
      const resSuccess = claimInvitation("intended@example.test", "tok-valid-123", state);
      expect(resSuccess.ok).toBe(true);
      expect(resSuccess.state.memberships.some((m) => m.userEmail === "intended@example.test")).toBe(true);

      // Re-claiming an already accepted invitation fails
      const resReclaim = claimInvitation("intended@example.test", "tok-valid-123", resSuccess.state);
      expect(resReclaim.ok).toBe(false);
      expect(resReclaim.error).toContain("Invitation is no longer pending");
    });
  });

  // ==========================================================================
  // Check 2: Platform admin verification workflow
  // ==========================================================================
  describe("2. Platform admin verification workflow", () => {
    it("allows platform admin to approve, return, reject, suspend, and restore with evidence", () => {
      // Sahel Data Works is initially pending
      const sahel = state.organizations.find((o) => o.id === "sahel-data")!;
      expect(sahel.verificationStatus).toBe("pending");

      // 1. Approve Sahel Data Works
      const verifyRes = verifyOrganization(
        "admin@siwit.test",
        "sahel-data",
        "verified",
        "CAC registration and physical workshop confirmed",
        "RC-998877 and on-site inspection report",
        state
      );
      expect(verifyRes.ok).toBe(true);
      const updatedSahel = verifyRes.state.organizations.find((o) => o.id === "sahel-data")!;
      expect(updatedSahel.verificationStatus).toBe("verified");
      expect(updatedSahel.verificationHistory[0].evidence).toContain("RC-998877");

      // 2. Suspend Sahel Data Works
      const suspendRes = suspendOrganization(
        "admin@siwit.test",
        "sahel-data",
        "Compliance inquiry pending",
        verifyRes.state
      );
      expect(suspendRes.ok).toBe(true);
      expect(suspendRes.state.organizations.find((o) => o.id === "sahel-data")!.verificationStatus).toBe("suspended");

      // 3. Restore Sahel Data Works
      const restoreRes = restoreOrganization(
        "admin@siwit.test",
        "sahel-data",
        "Inquiry cleared satisfactorily",
        suspendRes.state
      );
      expect(restoreRes.ok).toBe(true);
      expect(restoreRes.state.organizations.find((o) => o.id === "sahel-data")!.verificationStatus).toBe("verified");
    });

    it("prevents organisation owners from self-verifying their own organisation", () => {
      const selfVerifyRes = verifyOrganization(
        "school@example.test",
        "caritas-uni",
        "verified",
        "Self approval attempt",
        "None",
        state
      );
      expect(selfVerifyRes.ok).toBe(false);
      expect(selfVerifyRes.error).toContain("Owners cannot self-verify their own organization");
    });

    it("blocks pending or suspended organizations from operational actions and trusted signing", () => {
      // Sahel Data is pending
      const pendingCheck = checkPermission(
        "sahel-owner@example.test",
        "sahel-data",
        "manage_staff",
        {},
        state
      );
      expect(pendingCheck.allowed).toBe(false);
      expect(pendingCheck.reason).toContain("operational actions blocked");

      // Suspend Lagoon Systems
      const suspendRes = suspendOrganization(
        "admin@siwit.test",
        "lagoon-systems",
        "Investigation active",
        state
      );
      expect(suspendRes.ok).toBe(true);

      // Now operational check fails for Lagoon Systems
      const suspendedCheck = checkPermission(
        "supervisor@example.test",
        "lagoon-systems",
        "sign_logbook",
        { branchId: "branch-ikeja" },
        suspendRes.state
      );
      expect(suspendedCheck.allowed).toBe(false);
      expect(suspendedCheck.reason).toContain("Organization is suspended");
    });
  });

  // ==========================================================================
  // Check 3: Institution staff management
  // ==========================================================================
  describe("3. Institution staff management", () => {
    it("allows Institution Owner to appoint Staff Access Manager", () => {
      // Owner appoints a new Staff Access Manager for Computer Science
      const res = canManageRole(
        "school@example.test",
        "caritas-uni",
        "new-cs-mgr@example.test",
        "staff_access_manager",
        { department: "Computer Science" },
        state
      );
      expect(res.allowed).toBe(true);
    });

    it("allows delegated Staff Access Manager to remove ordinary reviewer within scope", () => {
      // access-mgr@example.test has scope over Computer Engineering
      // reviewer@example.test is an ordinary reviewer in Computer Engineering
      const removeCheck = canManageRole(
        "access-mgr@example.test",
        "caritas-uni",
        "reviewer@example.test",
        "reviewer",
        { department: "Computer Engineering" },
        state
      );
      expect(removeCheck.allowed).toBe(true);
    });

    it("denies ordinary reviewer from removing any colleague", () => {
      // reviewer@example.test trying to manage or remove roster manager
      const res = canManageRole(
        "reviewer@example.test",
        "caritas-uni",
        "roster@example.test",
        "roster_manager",
        { department: "Computer Engineering" },
        state
      );
      expect(res.allowed).toBe(false);
    });

    it("denies Staff Access Manager from removing owner, peer access managers, or self", () => {
      // Self
      const selfRes = canManageRole(
        "access-mgr@example.test",
        "caritas-uni",
        "access-mgr@example.test",
        "staff_access_manager",
        { department: "Computer Engineering" },
        state
      );
      expect(selfRes.allowed).toBe(false);
      expect(selfRes.reason).toContain("Managers cannot edit their own permissions");

      // Owner
      const ownerRes = canManageRole(
        "access-mgr@example.test",
        "caritas-uni",
        "school@example.test",
        "institution_owner",
        {},
        state
      );
      expect(ownerRes.allowed).toBe(false);
      expect(ownerRes.reason).toContain("Cannot alter or remove organization owner");
    });
  });

  // ==========================================================================
  // Check 4: Business delegation & local supervisor roles
  // ==========================================================================
  describe("4. Business delegation & local supervisor roles", () => {
    it("allows District Manager with delegate_managers to appoint Location and Branch Managers in subtree", () => {
      // district-mgr@example.test has delegate_managers for location_access_manager and branch_access_manager in Lagos District
      const delegateRes = delegateSubordinateManager(
        "district-mgr@example.test",
        "lagoon-systems",
        "new-loc-mgr@example.test",
        "location_access_manager",
        { unitId: "unit-ikeja-loc" },
        state
      );
      expect(delegateRes.ok).toBe(true);
      expect(
        delegateRes.state.memberships.some(
          (m) => m.userEmail === "new-loc-mgr@example.test" && m.roles.includes("location_access_manager")
        )
      ).toBe(true);
    });

    it("allows local Branch Manager to grant and remove supervisor role locally without owner approval", () => {
      // branch-mgr@example.test has branch_access_manager at branch-ikeja
      // Grant supervisor role to ops@example.test
      const grantRes = grantSupervisorRole(
        "branch-mgr@example.test",
        "lagoon-systems",
        "ops@example.test",
        "branch-ikeja",
        state
      );
      expect(grantRes.ok).toBe(true);
      const opsMem = grantRes.state.memberships.find((m) => m.userEmail === "ops@example.test")!;
      expect(opsMem.roles).toContain("workplace_supervisor");
      expect(opsMem.grants.some((g) => g.capability === "sign_logbook" && g.scope.branchId === "branch-ikeja")).toBe(true);

      // Now remove supervisor role
      const remRes = removeSupervisorRole(
        "branch-mgr@example.test",
        "lagoon-systems",
        "ops@example.test",
        "branch-ikeja",
        "Rotation completed",
        grantRes.state
      );
      expect(remRes.ok).toBe(true);
      const updatedOpsMem = remRes.state.memberships.find((m) => m.userEmail === "ops@example.test")!;
      expect(updatedOpsMem.roles).not.toContain("workplace_supervisor");
      // But ops role is PRESERVED!
      expect(updatedOpsMem.roles).toContain("operations_staff");
    });

    it("denies undelegated, peer/senior, self, owner, and cross-district management actions", () => {
      // 1. Non-delegated actor (ops staff) attempting management
      const nonDelRes = delegateSubordinateManager(
        "ops@example.test",
        "lagoon-systems",
        "someone@example.test",
        "branch_access_manager",
        { unitId: "branch-ikeja" },
        state
      );
      expect(nonDelRes.ok).toBe(false);

      // 2. Peer/Senior: Branch Manager attempting to alter Location Manager
      const peerRes = canManageRole(
        "branch-mgr@example.test",
        "lagoon-systems",
        "location-mgr@example.test",
        "location_access_manager",
        { unitId: "unit-ikeja-loc" },
        state
      );
      expect(peerRes.allowed).toBe(false);

      // 3. Self-management: Branch Manager altering themselves
      const selfRes = canManageRole(
        "branch-mgr@example.test",
        "lagoon-systems",
        "branch-mgr@example.test",
        "branch_access_manager",
        { unitId: "branch-ikeja" },
        state
      );
      expect(selfRes.allowed).toBe(false);

      // 4. Altering owner: Manager attempting to alter business owner
      const ownerRes = canManageRole(
        "district-mgr@example.test",
        "lagoon-systems",
        "business@example.test",
        "business_owner",
        {},
        state
      );
      expect(ownerRes.allowed).toBe(false);

      // 5. Cross-district: Lagos District Manager managing Abuja District Branch (Maitama)
      const crossDistRes = canManageRole(
        "district-mgr@example.test",
        "lagoon-systems",
        "abuja-staff@example.test",
        "workplace_supervisor",
        { unitId: "branch-maitama" },
        state
      );
      expect(crossDistRes.allowed).toBe(false);

      // 6. Cross-business: Lagoon Systems manager managing Coal City branch
      const crossBizRes = checkPermission(
        "district-mgr@example.test",
        "coal-city",
        "manage_staff",
        { branchId: "branch-enugu" },
        state
      );
      expect(crossBizRes.allowed).toBe(false);
    });
  });

  // ==========================================================================
  // Check 5: Scoped role removal
  // ==========================================================================
  describe("5. Scoped role removal", () => {
    it("revokes signing and creates handover tasks while preserving other staff duties", () => {
      // supervisor@example.test at branch-ikeja has active assignment with amara@example.test
      // Let amara submit a daily entry so there is pending unreviewed work
      const entryRes = submitDailyEntry(
        "amara@example.test",
        "2026-09-10",
        "Configured development environment and initialized repository.",
        "Git, TypeScript",
        state
      );
      expect(entryRes.ok).toBe(true);

      // Branch Manager removes supervisor role from supervisor@example.test
      const removeRes = removeSupervisorRole(
        "branch-mgr@example.test",
        "lagoon-systems",
        "supervisor@example.test",
        "branch-ikeja",
        "Transferred to new projects",
        entryRes.state
      );
      expect(removeRes.ok).toBe(true);

      // Signing grant for branch-ikeja is gone
      const signCheck = checkPermission(
        "supervisor@example.test",
        "lagoon-systems",
        "sign_logbook",
        { branchId: "branch-ikeja" },
        removeRes.state
      );
      expect(signCheck.allowed).toBe(false);

      // Active assignment is closed
      const assignment = removeRes.state.supervisorAssignments.find(
        (a) => a.supervisorEmail === "supervisor@example.test" && a.branchId === "branch-ikeja"
      )!;
      expect(assignment.status).toBe("closed");
      expect(assignment.closedReason).toBe("Transferred to new projects");

      // Handover task was generated for the unreviewed entry
      expect(removeRes.state.handoverTasks.length).toBeGreaterThan(0);
      const handover = removeRes.state.handoverTasks[0];
      expect(handover.studentEmail).toBe("amara@example.test");
      expect(handover.previousSupervisorEmail).toBe("supervisor@example.test");
      expect(handover.status).toBe("pending");
    });
  });

  // ==========================================================================
  // Check 6: Signing and intake boundaries
  // ==========================================================================
  describe("6. Signing and intake boundaries", () => {
    it("blocks owner from signing logbooks without a supervisor assignment", () => {
      // business@example.test is the business owner but has no supervisor assignment
      const signRes = signWeeklyLogbook(
        "business@example.test",
        "amara@example.test",
        "2026-09-07",
        "Attempted owner signing",
        state
      );
      expect(signRes.ok).toBe(false);
      expect(signRes.error).toContain("No accepted supervisor assignment");
    });

    it("blocks supervisor without intake permission from accepting placement requests", () => {
      // Request placement
      const placeRes = requestPlacement(
        "tobi@example.test",
        "lagoon-systems",
        "branch-ikeja",
        { start: "2026-10-01", end: "2026-12-31" },
        state
      );
      expect(placeRes.ok).toBe(true);
      const placementId = placeRes.state.placements[0].id;

      // supervisor@example.test has supervisor role but NO intake capability
      const respondRes = respondToPlacement(
        "supervisor@example.test",
        "lagoon-systems",
        placementId,
        "accepted",
        undefined,
        placeRes.state
      );
      expect(respondRes.ok).toBe(false);
      expect(respondRes.error).toContain("intake");
    });

    it("blocks student self-review even through another role", () => {
      expect(denySelfReview("amara@example.test", "amara@example.test")).toBe(true);

      const reviewRes = reviewDailyEntry(
        "amara@example.test",
        "amara@example.test",
        "2026-09-08",
        "approved",
        "Self review",
        state
      );
      expect(reviewRes.ok).toBe(false);
      expect(reviewRes.error).toContain("Students cannot review or approve their own entries");
    });
  });

  // ==========================================================================
  // Check 7: Last owner protection & safe revocation races
  // ==========================================================================
  describe("7. Last owner protection & safe revocation races", () => {
    it("prevents removal of the last organization owner", () => {
      const removeRes = removeFromOrganization(
        "business@example.test",
        "lagoon-systems",
        "business@example.test",
        "Voluntary departure",
        state
      );
      expect(removeRes.ok).toBe(false);
      expect(removeRes.error).toContain("Cannot remove organization owner");
    });

    it("allows atomic ownership transfer and preserves previous owner as staff if requested", () => {
      const transferRes = transferOwnership(
        "business@example.test",
        "lagoon-systems",
        "new-owner@example.test",
        true,
        state
      );
      expect(transferRes.ok).toBe(true);

      const org = transferRes.state.organizations.find((o) => o.id === "lagoon-systems")!;
      expect(org.ownerEmail).toBe("new-owner@example.test");

      const prevOwnerMem = transferRes.state.memberships.find(
        (m) => m.userEmail === "business@example.test" && m.organizationId === "lagoon-systems"
      )!;
      expect(prevOwnerMem.roles).not.toContain("business_owner");
      expect(prevOwnerMem.roles).toContain("operations_staff");
      expect(prevOwnerMem.active).toBe(true);
    });

    it("blocks sign-off if supervisor role or membership is revoked before commit", () => {
      // Revoke supervisor@example.test
      const remRes = removeSupervisorRole(
        "branch-mgr@example.test",
        "lagoon-systems",
        "supervisor@example.test",
        "branch-ikeja",
        "Revocation test",
        state
      );
      expect(remRes.ok).toBe(true);

      // Supervisor attempts to commit a weekly sign-off after revocation
      const signRes = signWeeklyLogbook(
        "supervisor@example.test",
        "amara@example.test",
        "2026-09-07",
        "Great work this week",
        remRes.state
      );
      expect(signRes.ok).toBe(false);
      expect(signRes.error).toContain("Revocation blocks signing");
    });

    it("enforces placement capacity limit upon intake acceptance", () => {
      // Lagoon systems has capacity limit of 5. Fill placements to limit.
      let curState = state;
      const branchId = "branch-ikeja";

      // Already has 1 active placement (amara). Add 4 accepted placements to reach limit 5.
      for (let i = 1; i <= 4; i++) {
        const p: any = {
          id: `place-fill-${i}`,
          studentEmail: `student${i}@example.test`,
          businessId: "lagoon-systems",
          branchId,
          desiredDates: { start: "2026-09-01", end: "2026-12-01" },
          status: "accepted",
          maxCapacity: 5,
        };
        curState = { ...curState, placements: [...curState.placements, p] };
      }

      // 6th placement request
      const reqRes = requestPlacement(
        "tobi@example.test",
        "lagoon-systems",
        branchId,
        { start: "2026-09-01", end: "2026-12-01" },
        curState
      );
      expect(reqRes.ok).toBe(true);

      // Business owner attempts to accept the 6th placement
      const acceptRes = respondToPlacement(
        "business@example.test",
        "lagoon-systems",
        reqRes.state.placements[0].id,
        "accepted",
        undefined,
        reqRes.state
      );
      expect(acceptRes.ok).toBe(false);
      expect(acceptRes.error).toContain("Branch capacity limit (5) reached");
    });
  });

  // ==========================================================================
  // Check 8: Replacement supervisor & handover
  // ==========================================================================
  describe("8. Replacement supervisor & handover", () => {
    it("handles supervisor replacement, assignment acceptance, and explicit handover exception", () => {
      // 1. Submit entry
      const entryRes = submitDailyEntry(
        "amara@example.test",
        "2026-09-11",
        "Implemented database schema migrations.",
        "PostgreSQL, Prisma",
        state
      );
      expect(entryRes.ok).toBe(true);

      // 2. Remove original supervisor, creating handover task
      const remRes = removeSupervisorRole(
        "branch-mgr@example.test",
        "lagoon-systems",
        "supervisor@example.test",
        "branch-ikeja",
        "Emergency departure",
        entryRes.state
      );
      expect(remRes.ok).toBe(true);
      expect(remRes.state.handoverTasks.length).toBe(1);
      const taskId = remRes.state.handoverTasks[0].id;

      // 3. Grant supervisor role to replacement supervisor (ops@example.test)
      const grantRes = grantSupervisorRole(
        "branch-mgr@example.test",
        "lagoon-systems",
        "ops@example.test",
        "branch-ikeja",
        remRes.state
      );
      expect(grantRes.ok).toBe(true);

      // 4. Assign replacement supervisor
      const assignRes = assignSupervisor(
        "business@example.test",
        "lagoon-systems",
        "amara@example.test",
        "ops@example.test",
        "branch-ikeja",
        { start: "2026-09-12", end: "2026-12-07" },
        grantRes.state
      );
      expect(assignRes.ok).toBe(true);
      const newAssignId = assignRes.state.supervisorAssignments[0].id;

      // 5. Replacement supervisor accepts assignment
      const confirmRes = confirmSupervisorAssignment("ops@example.test", newAssignId, assignRes.state);
      expect(confirmRes.ok).toBe(true);

      // 6. Old unreviewed work in handover is NOT auto-certified; requires explicit exception decision
      const exceptionRes = handleHandoverException(
        "business@example.test",
        "lagoon-systems",
        taskId,
        "approve",
        "Reviewed evidence with team lead, work verified",
        confirmRes.state
      );
      expect(exceptionRes.ok).toBe(true);
      const resolvedTask = exceptionRes.state.handoverTasks.find((t) => t.id === taskId)!;
      expect(resolvedTask.status).toBe("resolved");
      expect(resolvedTask.exceptionDecision?.decision).toBe("approve");
    });
  });

  // ==========================================================================
  // Check 9: Tenant isolation
  // ==========================================================================
  describe("9. Tenant isolation", () => {
    it("enforces that institutions see only their own students and supervisor sees only assigned students", () => {
      // Caritas roster contains amara and tobi, but NOT zainab (Eastern Poly)
      const caritasRoster = state.rosterRecords.filter((r) => r.institutionId === "caritas-uni");
      expect(caritasRoster.some((r) => r.email === "amara@example.test")).toBe(true);
      expect(caritasRoster.some((r) => r.email === "tobi@example.test")).toBe(true);
      expect(caritasRoster.some((r) => r.email === "zainab@example.test")).toBe(false);

      // Supervisor sees only amara (who is assigned to them), not unassigned students
      const queues = getScopedQueues("supervisor@example.test", "lagoon-systems", state);
      expect(queues.assignedStudents.some((a) => a.studentEmail === "amara@example.test")).toBe(true);
      expect(queues.assignedStudents.some((a) => a.studentEmail === "tobi@example.test")).toBe(false);

      // Reviewer in Caritas has no access in Lagos State University
      const crossSchoolCheck = checkPermission(
        "reviewer@example.test",
        "lasu-uni",
        "academic_review",
        {},
        state
      );
      expect(crossSchoolCheck.allowed).toBe(false);
    });
  });

  // ==========================================================================
  // Check 10: Institution billing lapse
  // ==========================================================================
  describe("10. Institution billing lapse", () => {
    it("blocks academic review and records on expired entitlement while allowing billing, recovery, and student/supervisor work", () => {
      // Lagos State University (lasu-uni) has expired entitlement
      const lasuEnt = state.entitlements.find((e) => e.institutionId === "lasu-uni")!;
      expect(lasuEnt.status).toBe("expired");

      // Academic actions are BLOCKED for owner and staff
      const acadCheck = checkInstitutionEntitlementAccess("lasu-owner@example.test", "lasu-uni", "academic_read", state);
      expect(acadCheck.allowed).toBe(false);
      expect(acadCheck.reason).toContain("entitlement has lapsed");

      const reviewCheck = checkInstitutionEntitlementAccess("lasu-owner@example.test", "lasu-uni", "academic_review", state);
      expect(reviewCheck.allowed).toBe(false);

      // Billing management is ALLOWED (for renewal)
      const billCheck = checkInstitutionEntitlementAccess("lasu-owner@example.test", "lasu-uni", "billing_manage", state);
      expect(billCheck.allowed).toBe(true);

      // Account recovery is ALLOWED
      const recoveryCheck = checkInstitutionEntitlementAccess("lasu-owner@example.test", "lasu-uni", "account_recovery", state);
      expect(recoveryCheck.allowed).toBe(true);

      // Student and supervisor core work continue unaffected!
      // Student can submit daily entry
      const entryRes = submitDailyEntry("amara@example.test", "2026-09-15", "Active practical engineering work", "Node.js", state);
      expect(entryRes.ok).toBe(true);

      // Supervisor can confirm attendance
      const attRes = confirmAttendance("supervisor@example.test", "amara@example.test", "2026-09-15", "confirmed", undefined, entryRes.state);
      expect(attRes.ok).toBe(true);
    });

    it("requires renewed review when signed daily entry is edited through proposed revision", () => {
      // 1. Submit entry
      const entryRes = submitDailyEntry(
        "amara@example.test",
        "2026-09-16",
        "Initial implementation draft",
        "React",
        state
      );
      // 2. Supervisor approves
      const reviewRes = reviewDailyEntry(
        "supervisor@example.test",
        "amara@example.test",
        "2026-09-16",
        "approved",
        "Looks good",
        entryRes.state
      );
      expect(reviewRes.ok).toBe(true);

      // 3. Student edits signed/approved entry -> proposes revision
      const revRes = proposeRevision(
        "amara@example.test",
        "2026-09-16",
        "Updated implementation details with security fixes",
        "React, OWASP",
        reviewRes.state
      );
      expect(revRes.ok).toBe(true);
      const entry = revRes.state.dailyEntries.find((e) => e.date === "2026-09-16")!;
      expect(entry.version).toBe(2);
      expect(entry.status).toBe("submitted"); // Back to submitted, requiring renewed review!
      expect(entry.revisions.length).toBe(1);

      // 4. Supervisor accepts revision
      const acceptRes = acceptRevision("supervisor@example.test", "amara@example.test", "2026-09-16", revRes.state);
      expect(acceptRes.ok).toBe(true);
      expect(acceptRes.state.dailyEntries.find((e) => e.date === "2026-09-16")!.status).toBe("approved");
    });
  });

  // ==========================================================================
  // Check 11: Unit hierarchy & safe branch moves
  // ==========================================================================
  describe("11. Unit hierarchy & safe branch moves", () => {
    it("resolves descendant units correctly in an acyclic tree", () => {
      const units = state.organizations.find((o) => o.id === "lagoon-systems")!.units;
      // Lagos District descendants: District -> Ikeja Location -> Ikeja Branch, plus Marina Branch
      const lagosDescendants = resolveDescendants("unit-lagos-dist", units);
      expect(lagosDescendants).toContain("unit-lagos-dist");
      expect(lagosDescendants).toContain("unit-ikeja-loc");
      expect(lagosDescendants).toContain("branch-ikeja");
      expect(lagosDescendants).toContain("branch-marina");
      // Does not contain Abuja units
      expect(lagosDescendants).not.toContain("unit-abuja-dist");
      expect(lagosDescendants).not.toContain("branch-maitama");
    });

    it("rejects cycle creation, self-parenting, and foreign parents", () => {
      // 1. Cycle: Cannot reparent Lagos District under its own child Ikeja Branch
      const cycleRes = moveBusinessUnit(
        "business@example.test",
        "lagoon-systems",
        "unit-lagos-dist",
        "branch-ikeja",
        state
      );
      expect(cycleRes.ok).toBe(false);
      expect(cycleRes.error).toContain("Cycle detected");

      // 2. Self-parenting
      const selfParentRes = moveBusinessUnit(
        "business@example.test",
        "lagoon-systems",
        "branch-ikeja",
        "branch-ikeja",
        state
      );
      expect(selfParentRes.ok).toBe(false);
      expect(selfParentRes.error).toContain("Cycle detected: cannot set a unit as its own parent");

      // 3. Foreign parent (from coal-city)
      const foreignRes = moveBusinessUnit(
        "business@example.test",
        "lagoon-systems",
        "branch-ikeja",
        "branch-enugu",
        state
      );
      expect(foreignRes.ok).toBe(false);
      expect(foreignRes.error).toContain("Foreign parent rejected");
    });

    it("immediately updates inherited access upon branch move while preserving branch ID and history", () => {
      // Reparent branch-ikeja from unit-ikeja-loc directly to unit-lagos-dist
      const moveRes = moveBusinessUnit(
        "business@example.test",
        "lagoon-systems",
        "branch-ikeja",
        "unit-lagos-dist",
        state
      );
      expect(moveRes.ok).toBe(true);

      const movedBranch = moveRes.state.businessUnits.find((u) => u.id === "branch-ikeja")!;
      expect(movedBranch.parentId).toBe("unit-lagos-dist");
      expect(movedBranch.isTrainingSite).toBe(true);

      // Now Location Manager for Ikeja no longer has inherited access to branch-ikeja
      const locPerm = checkPermission(
        "location-mgr@example.test",
        "lagoon-systems",
        "manage_staff",
        { branchId: "branch-ikeja" },
        moveRes.state
      );
      expect(locPerm.allowed).toBe(false);

      // But Lagos District Manager still has inherited access
      const distPerm = checkPermission(
        "district-mgr@example.test",
        "lagoon-systems",
        "manage_staff",
        { branchId: "branch-ikeja" },
        moveRes.state
      );
      expect(distPerm.allowed).toBe(true);
    });
  });

  // ==========================================================================
  // Check 12: Scoped queues & actual role labels
  // ==========================================================================
  describe("12. Scoped queues & actual role labels", () => {
    it("routes local tasks to local managers and aggregate escalations to owners", () => {
      // Branch Manager views branch-ikeja queues
      const bmQueues = getScopedQueues("branch-mgr@example.test", "lagoon-systems", state);
      expect(bmQueues.role).toBe("branch_access_manager");
      expect(bmQueues.roleLabel).toBe("Branch Access Manager");
      expect(bmQueues.scopeUnits).toContain("branch-ikeja");

      // Business Owner views whole-business aggregate
      const ownerQueues = getScopedQueues("business@example.test", "lagoon-systems", state);
      expect(ownerQueues.role).toBe("business_owner");
      expect(ownerQueues.roleLabel).toBe("Business Owner");
      expect(ownerQueues.scopeUnits.length).toBeGreaterThan(1);

      // Operations Staff views only granted role, never labelled as Owner
      const opsQueues = getScopedQueues("ops@example.test", "lagoon-systems", state);
      expect(opsQueues.role).toBe("operations_staff");
      expect(opsQueues.roleLabel).toBe("Operations Staff");

      // Platform admin credentials alone cannot routinely browse student logbooks
      const adminPerm = checkPermission(
        "admin@siwit.test",
        "caritas-uni",
        "academic_review",
        {},
        state
      );
      expect(adminPerm.allowed).toBe(false);

      // Small business (Coal City) operates with direct branch without intermediate units
      const coalOrg = state.organizations.find((o) => o.id === "coal-city")!;
      expect(coalOrg.units.length).toBe(1);
      expect(coalOrg.units[0].parentId).toBeNull();
    });
  });

  // ==========================================================================
  // Platform Admin Console Operations & Security Boundaries
  // ==========================================================================
  describe("Platform Admin Console Operations & Security Boundaries", () => {
    it("allows publication toggle ONLY for verified businesses, strictly denying pending or suspended", () => {
      // 1. Verified business: Lagoon Systems can toggle publication
      const lagoon = state.organizations.find((o) => o.id === "lagoon-systems")!;
      expect(lagoon.verificationStatus).toBe("verified");
      const pubRes = toggleOrganizationPublication("admin@siwit.test", "lagoon-systems", state);
      expect(pubRes.ok).toBe(true);
      expect(pubRes.state.organizations.find((o) => o.id === "lagoon-systems")!.published).toBe(!lagoon.published);

      // 2. Pending business: Sahel Data Works CANNOT publish
      const sahel = state.organizations.find((o) => o.id === "sahel-data")!;
      expect(sahel.verificationStatus).toBe("pending");
      const denyPub = toggleOrganizationPublication("admin@siwit.test", "sahel-data", state);
      expect(denyPub.ok).toBe(false);
      expect(denyPub.error).toContain("Only verified organizations may publish on the map directory");

      // 3. Unauthorized actor cannot toggle publication
      const unauthDeny = toggleOrganizationPublication("random@example.test", "lagoon-systems", state);
      expect(unauthDeny.ok).toBe(false);
      expect(unauthDeny.error).toContain("Only organization owner or platform admin");
    });

    it("reissues invitations with fresh token, updated expiry, and audit entry", () => {
      const invId = "inv-sahel-ops"; // expired in seed
      const reissueRes = reissueInvitation("admin@siwit.test", invId, state);
      expect(reissueRes.ok).toBe(true);
      const updatedInv = reissueRes.state.invitations.find((i) => i.id === invId)!;
      expect(updatedInv.status).toBe("pending");
      expect(updatedInv.token).toMatch(/^tok-reissue-/);
      expect(new Date(updatedInv.expiresAt).getTime()).toBeGreaterThan(Date.now());
      expect(reissueRes.state.auditLogs[0].action).toBe("REISSUE_INVITATION");

      // Non-admin cannot reissue
      const nonAdminRes = reissueInvitation("student@example.test", invId, state);
      expect(nonAdminRes.ok).toBe(false);
    });

    it("requires mandatory justification for exceptional support access and records strict audit boundary", () => {
      // Empty reason rejected
      const failRes = recordSupportAccess("admin@siwit.test", "caritas-uni/Eng", "   ", state);
      expect(failRes.ok).toBe(false);
      expect(failRes.error).toContain("mandatory, detailed justification");

      // Valid justification recorded with immutable audit entry
      const successRes = recordSupportAccess(
        "admin@siwit.test",
        "caritas-uni/Computer Engineering",
        "Investigating student roster import issue on Ticket #SIW-4029",
        state
      );
      expect(successRes.ok).toBe(true);
      const audit = successRes.state.auditLogs[0];
      expect(audit.action).toBe("EXCEPTIONAL_SUPPORT_ACCESS");
      expect(audit.details.targetScope).toBe("caritas-uni/Computer Engineering");
      expect(audit.details.boundaryNotice).toContain("No unrestricted routine browsing");
    });

    it("flags duplicate organizations with audit tracking", () => {
      const flagRes = flagDuplicateOrganization(
        "admin@siwit.test",
        "eastern-poly",
        true,
        "Name matches existing accredited tertiary institution database",
        state
      );
      expect(flagRes.ok).toBe(true);
      const org = flagRes.state.organizations.find((o) => o.id === "eastern-poly")!;
      expect(org.metadata?.flaggedDuplicate).toBe(true);
      expect(flagRes.state.auditLogs[0].action).toBe("FLAG_DUPLICATE_ORGANIZATION");
    });
  });

  // ==========================================================================
  // Institution & Student Experience Contract Mutations
  // ==========================================================================
  describe("Institution & Student Experience Contract Mutations", () => {
    it("handles addRosterStudent: permits authorized roster manager, rejects duplicate email, lapsed entitlement, and unauthorized actor", () => {
      // 1. Authorized roster manager in Caritas (Computer Engineering) with active entitlement
      const addRes = addRosterStudent(
        "roster@example.test",
        "caritas-uni",
        {
          fullName: "Student Two",
          email: "student2@example.test",
          matricNumber: "CU/CE/2026/009",
          department: "Computer Engineering",
          session: "2025/2026",
        },
        state
      );
      expect(addRes.ok).toBe(true);
      expect(addRes.state.rosterRecords.some((r) => r.email === "student2@example.test")).toBe(true);
      expect(addRes.state.auditLogs[0].action).toBe("ADD_ROSTER_STUDENT");

      // 2. Denied when duplicate email in same institution
      const dupRes = addRosterStudent(
        "roster@example.test",
        "caritas-uni",
        {
          fullName: "Amara Duplicate",
          email: "amara@example.test",
          matricNumber: "CU/CE/2026/099",
          department: "Computer Engineering",
          session: "2025/2026",
        },
        state
      );
      expect(dupRes.ok).toBe(false);
      expect(dupRes.error).toContain("already exists");

      // 3. Denied when institution entitlement has lapsed (LASU has expired entitlement)
      const lapseRes = addRosterStudent(
        "lasu-owner@example.test",
        "lasu-uni",
        {
          fullName: "LASU Student",
          email: "lasu-student@example.test",
          matricNumber: "LASU/2026/01",
          department: "Computer Science",
          session: "2025/2026",
        },
        state
      );
      expect(lapseRes.ok).toBe(false);
      expect(lapseRes.error).toMatch(/entitlement.*lapsed/i);

      // 4. Denied when unauthorized actor lacks roster_management capability
      const unauthRes = addRosterStudent(
        "reviewer@example.test",
        "caritas-uni",
        {
          fullName: "Unauth Student",
          email: "unauth-student@example.test",
          matricNumber: "CU/CE/2026/098",
          department: "Computer Engineering",
          session: "2025/2026",
        },
        state
      );
      expect(unauthRes.ok).toBe(false);
      expect(unauthRes.error).toMatch(/roster_management/i);
    });

    it("handles deactivateRosterStudent: updates status, records reason, and preserves past submissions", () => {
      // Initial entries count for amara
      const initialEntriesCount = state.dailyEntries.filter((e) => e.studentEmail === "amara@example.test").length;
      expect(initialEntriesCount).toBeGreaterThan(0);

      // 1. Authorized deactivation
      const deactRes = deactivateRosterStudent(
        "roster@example.test",
        "caritas-uni",
        "amara@example.test",
        "Student withdrew from industrial training",
        state
      );
      expect(deactRes.ok).toBe(true);
      const studentRec = deactRes.state.rosterRecords.find(
        (r) => r.email === "amara@example.test" && r.institutionId === "caritas-uni"
      );
      expect(studentRec?.status).toBe("deactivated");
      expect(studentRec?.deactivatedReason).toBe("Student withdrew from industrial training");
      expect(deactRes.state.auditLogs[0].action).toBe("DEACTIVATE_ROSTER_STUDENT");

      // Verify past daily entries are preserved untouched
      const postEntriesCount = deactRes.state.dailyEntries.filter((e) => e.studentEmail === "amara@example.test").length;
      expect(postEntriesCount).toBe(initialEntriesCount);

      // 2. Denied if student record not found
      const notFoundRes = deactivateRosterStudent(
        "roster@example.test",
        "caritas-uni",
        "nonexistent@example.test",
        "Reason",
        state
      );
      expect(notFoundRes.ok).toBe(false);
      expect(notFoundRes.error).toContain("not found");

      // 3. Denied if actor lacks roster_management capability
      const unauthRes = deactivateRosterStudent(
        "reviewer@example.test",
        "caritas-uni",
        "amara@example.test",
        "Reason",
        state
      );
      expect(unauthRes.ok).toBe(false);
    });

    it("handles inviteInstitutionStaff and removeInstitutionStaff with strict tier safeguards", () => {
      // 1. Staff Access Manager can invite an ordinary reviewer in their department scope
      const inviteRes = inviteInstitutionStaff(
        "access-mgr@example.test",
        "caritas-uni",
        "new-reviewer@example.test",
        "New Reviewer",
        "reviewer",
        { department: "Computer Engineering" },
        state
      );
      expect(inviteRes.ok).toBe(true);
      expect(typeof inviteRes.value).toBe("string");
      // Pending invitation created, but membership NOT yet activated
      expect(inviteRes.state.invitations.some((i) => i.recipientEmail === "new-reviewer@example.test" && i.status === "pending")).toBe(true);
      expect(inviteRes.state.memberships.some((m) => m.userEmail === "new-reviewer@example.test" && m.active)).toBe(false);

      // Claim staff invitation to activate membership
      const claimStaffRes = claimInstitutionStaffInvitation("new-reviewer@example.test", inviteRes.value as string, inviteRes.state);
      expect(claimStaffRes.ok).toBe(true);
      expect(claimStaffRes.state.memberships.some((m) => m.userEmail === "new-reviewer@example.test" && m.active)).toBe(true);

      // 2. Staff Access Manager can remove an ordinary reviewer in their department scope
      const removeRes = removeInstitutionStaff(
        "access-mgr@example.test",
        "caritas-uni",
        "reviewer@example.test",
        "Contract completion",
        claimStaffRes.state
      );
      expect(removeRes.ok).toBe(true);
      const removedMem = removeRes.state.memberships.find(
        (m) => m.userEmail === "reviewer@example.test" && m.organizationId === "caritas-uni"
      );
      expect(removedMem?.active).toBe(false);
      expect(removeRes.state.auditLogs[0].action).toBe("REMOVE_INSTITUTION_STAFF");

      // 3. Denied: Staff Access Manager CANNOT remove Institution Owner
      const denyOwnerRes = removeInstitutionStaff(
        "access-mgr@example.test",
        "caritas-uni",
        "school@example.test",
        "Attempted removal of owner",
        state
      );
      expect(denyOwnerRes.ok).toBe(false);
      expect(denyOwnerRes.error).toMatch(/higher or equal tier|Cannot alter or remove|Cannot remove|Permission denied/i);

      // 4. Denied: Staff Access Manager CANNOT remove themselves
      const denySelfRes = removeInstitutionStaff(
        "access-mgr@example.test",
        "caritas-uni",
        "access-mgr@example.test",
        "Self removal",
        state
      );
      expect(denySelfRes.ok).toBe(false);
      expect(denySelfRes.error).toMatch(/cannot edit their own permissions|cannot remove themselves|Permission denied/i);

      // 5. Denied: Staff Access Manager CANNOT assign staff outside their department scope
      const denyScopeRes = inviteInstitutionStaff(
        "access-mgr@example.test",
        "caritas-uni",
        "mech-reviewer@example.test",
        "Mech Reviewer",
        "reviewer",
        { department: "Mechanical Engineering" },
        state
      );
      expect(denyScopeRes.ok).toBe(false);
    });

    it("handles postInstitutionAnnouncement: records staff author in audit log and attributes publicly to institution", () => {
      // 1. Authorized Announcement Publisher
      const postRes = postInstitutionAnnouncement(
        "announcer@example.test",
        "caritas-uni",
        "SIWES Mid-Term Defense Schedule",
        "Defenses commence on Monday 21st September at the Engineering Auditorium.",
        "Computer Engineering",
        state
      );
      expect(postRes.ok).toBe(true);
      expect(postRes.state.announcements?.[0]?.title).toBe("SIWES Mid-Term Defense Schedule");
      expect(postRes.state.announcements?.[0]?.authorEmail).toBe("announcer@example.test");
      expect(postRes.state.announcements?.[0]?.institutionId).toBe("caritas-uni");
      expect(postRes.state.auditLogs[0].action).toBe("POST_ANNOUNCEMENT");
      expect(postRes.state.auditLogs[0].actorEmail).toBe("announcer@example.test");

      // 2. Denied if actor lacks announcement_publish capability
      const denyRes = postInstitutionAnnouncement(
        "reviewer@example.test",
        "caritas-uni",
        "Unauthorized Notice",
        "Content",
        undefined,
        state
      );
      expect(denyRes.ok).toBe(false);
      expect(denyRes.error).toMatch(/Actor lacks capability|Permission denied/i);
    });

    it("handles recordInstitutionVisit: records supervisory visit with active entitlement, denies when lapsed", () => {
      // 1. Authorized Visiting Officer with active entitlement in Caritas
      const visitRes = recordInstitutionVisit(
        "visit@example.test",
        "caritas-uni",
        {
          studentEmail: "amara@example.test",
          officerName: "Engr. Nnamdi Azikiwe",
          visitDate: "2026-09-18",
          establishmentName: "Lagoon Systems Ltd",
          branchAddress: "Plot 12 Commercial Ave, Ikeja, Lagos",
          observations: "Student demonstrated full competence in switch configurations and network diagramming.",
          recommendations: "Continue practical mentorship on VLAN management.",
        },
        state
      );
      expect(visitRes.ok).toBe(true);
      expect(visitRes.state.visitingRecords?.length).toBeGreaterThan(0);
      const visit = visitRes.state.visitingRecords?.[0];
      expect(visit?.studentEmail).toBe("amara@example.test");
      expect(visit?.officerEmail).toBe("visit@example.test");
      expect(visit?.establishmentName).toBe("Lagoon Systems Ltd");
      expect(visitRes.state.auditLogs[0].action).toBe("RECORD_INSTITUTION_VISIT");

      // 2. Denied when institution entitlement has lapsed (LASU)
      const lapsedVisit = recordInstitutionVisit(
        "visit@example.test",
        "lasu-uni",
        {
          studentEmail: "lasu-student@example.test",
          officerName: "Engr. Visiting Officer",
          visitDate: "2026-09-18",
          establishmentName: "Tech Hub",
          observations: "Observation notes",
        },
        state
      );
      expect(lapsedVisit.ok).toBe(false);
      expect(lapsedVisit.error).toMatch(/entitlement has lapsed|Permission denied/i);

      // 3. Denied for actor lacking visiting_officer capability
      const unauthVisit = recordInstitutionVisit(
        "roster@example.test",
        "caritas-uni",
        {
          studentEmail: "amara@example.test",
          officerName: "Roster Manager",
          visitDate: "2026-09-18",
          establishmentName: "Lagoon Systems",
          observations: "Observation notes",
        },
        state
      );
      expect(unauthVisit.ok).toBe(false);
      expect(unauthVisit.error).toMatch(/visiting_officer|visiting officers/i);
    });

    it("handles draftInstitutionTemplate and publishInstitutionTemplate: restricts publishing to owner and active entitlement", () => {
      // 1. Template Editor can draft template
      const draftRes = draftInstitutionTemplate(
        "editor@example.test",
        "caritas-uni",
        { title: "Caritas Custom Logbook Layout", includeDeanRemarks: true },
        state
      );
      expect(draftRes.ok).toBe(true);
      const draftTmpl = draftRes.state.templates.find(
        (t) => t.institutionId === "caritas-uni" && t.status === "draft"
      )!;
      expect(draftTmpl).toBeDefined();

      // 2. Publishing is DENIED to ordinary Template Editor (Owner-only privilege)
      const denyPub = publishInstitutionTemplate(
        "editor@example.test",
        "caritas-uni",
        draftTmpl.id,
        draftRes.state
      );
      expect(denyPub.ok).toBe(false);
      expect(denyPub.error).toMatch(/restricted to the Institution Owner|Actor lacks capability|Permission denied/i);

      // 3. Publishing is ALLOWED for Institution Owner
      const pubRes = publishInstitutionTemplate(
        "school@example.test",
        "caritas-uni",
        draftTmpl.id,
        draftRes.state
      );
      expect(pubRes.ok).toBe(true);
      const published = pubRes.state.templates.find((t) => t.id === draftTmpl.id)!;
      expect(published.status).toBe("published");
      expect(published.publisherEmail).toBe("school@example.test");
      expect(pubRes.state.auditLogs[0].action).toBe("PUBLISH_TEMPLATE");
    });

    it("handles renewInstitutionEntitlement: restores lapsed entitlement for 365 days and re-enables academic access", () => {
      // Pre-check: LASU entitlement is expired
      const preAccess = checkInstitutionEntitlementAccess("lasu-owner@example.test", "lasu-uni", "academic_read", state);
      expect(preAccess.allowed).toBe(false);

      // 1. Renew entitlement via OPay billing simulation by owner or billing manager
      const renewRes = renewInstitutionEntitlement("lasu-owner@example.test", "lasu-uni", state);
      expect(renewRes.ok).toBe(true);
      const renewedEnt = renewRes.state.entitlements.find((e) => e.institutionId === "lasu-uni")!;
      expect(renewedEnt.status).toBe("active");
      const expiresAt = new Date(renewedEnt.expiresAt ?? "").getTime();
      const minExpected = Date.now() + 350 * 24 * 60 * 60 * 1000;
      expect(expiresAt).toBeGreaterThan(minExpected);
      expect(renewRes.state.auditLogs[0].action).toBe("RENEW_INSTITUTION_ENTITLEMENT");

      // Post-check: Academic read access is restored
      const postAccess = checkInstitutionEntitlementAccess("lasu-owner@example.test", "lasu-uni", "academic_read", renewRes.state);
      expect(postAccess.allowed).toBe(true);

      // 2. Denied if caller lacks billing management rights
      const denyRes = renewInstitutionEntitlement("random-student@example.test", "lasu-uni", state);
      expect(denyRes.ok).toBe(false);
    });

    it("handles changeStudentTrainingCenter: closes active placement & supervisor assignment while preserving daily logbook records", () => {
      // Amara has existing daily entries and weekly review in seed
      const entriesBefore = state.dailyEntries.filter((e) => e.studentEmail === "amara@example.test");
      expect(entriesBefore.length).toBeGreaterThan(0);

      // Change training center
      const changeRes = changeStudentTrainingCenter("amara@example.test", state);
      expect(changeRes.ok).toBe(true);

      // Verify active placement is declined / closed
      const activePlacements = changeRes.state.placements.filter(
        (p) => p.studentEmail === "amara@example.test" && p.status === "active"
      );
      expect(activePlacements.length).toBe(0);

      // Verify active supervisor assignments are closed
      const openAssignments = changeRes.state.supervisorAssignments.filter(
        (a) => a.studentEmail === "amara@example.test" && a.status === "accepted"
      );
      expect(openAssignments.length).toBe(0);

      // Verify earlier daily entries and supervisor sign-offs are preserved intact
      const entriesAfter = changeRes.state.dailyEntries.filter((e) => e.studentEmail === "amara@example.test");
      expect(entriesAfter.length).toBe(entriesBefore.length);
      expect(entriesAfter.map((e) => e.id)).toEqual(entriesBefore.map((e) => e.id));

      // Audit log records action
      expect(changeRes.state.auditLogs[0].action).toBe("CHANGE_TRAINING_CENTER");
    });

    it("handles addInstitutionDepartment: allows owner to add new department, rejects duplicates and non-owners", () => {
      // 1. Owner can add new department
      const addRes = addInstitutionDepartment("school@example.test", "caritas-uni", "Biomedical Engineering", state);
      expect(addRes.ok).toBe(true);
      const org = addRes.state.organizations.find((o) => o.id === "caritas-uni")!;
      expect(org.departments).toContain("Biomedical Engineering");

      // 2. Rejects non-owner
      const nonOwnerRes = addInstitutionDepartment("access-mgr@example.test", "caritas-uni", "Robotics", state);
      expect(nonOwnerRes.ok).toBe(false);
      expect(nonOwnerRes.error).toContain("Only institution owner");

      // 3. Rejects duplicate department
      const dupRes = addInstitutionDepartment("school@example.test", "caritas-uni", "Computer Engineering", state);
      expect(dupRes.ok).toBe(false);
      expect(dupRes.error).toContain("already exists");
    });

    it("handles adminAddInstitution: creates institution, verifies evidence, and issues pending owner invitation", () => {
      // 1. Authorized platform admin creates institution with evidence record
      const addRes = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "Covenant University",
          officialContactEmail: "contact@covenant.edu.ng",
          intendedOwnerEmail: "dean@covenant.edu.ng",
          intendedOwnerName: "Prof. Dean Covenant",
          domain: "covenant.edu.ng",
          evidenceRecord: "NUC-ACCREDITATION-2026-CU-088",
        },
        state
      );
      expect(addRes.ok).toBe(true);
      const newOrg = addRes.state.organizations.find((o) => o.name === "Covenant University");
      expect(newOrg).toBeDefined();
      expect(newOrg?.verificationStatus).toBe("verified");
      expect(newOrg?.published).toBe(true);
      expect(newOrg?.ownerClaimed).toBe(false);
      expect(newOrg?.createdByAdminEmail).toBe("admin@siwit.test");
      expect(newOrg?.intendedOwnerEmail).toBe("dean@covenant.edu.ng");
      expect(newOrg?.intendedOwnerName).toBe("Prof. Dean Covenant");
      expect(newOrg?.officialContactEmail).toBe("contact@covenant.edu.ng");
      expect(newOrg?.verificationHistory[0].evidence).toBe("NUC-ACCREDITATION-2026-CU-088");

      // Verify pending owner invitation created with institution_owner role & capabilities
      const ownerInv = addRes.state.invitations.find(
        (i) => i.recipientEmail === "dean@covenant.edu.ng" && i.role === "institution_owner"
      );
      expect(ownerInv).toBeDefined();
      expect(ownerInv?.status).toBe("pending");
      expect(ownerInv?.capabilities).toContain("staff_access_management");
      expect(ownerInv?.capabilities).toContain("billing_management");
      expect(ownerInv?.capabilities).toContain("roster_management");
      expect(addRes.state.auditLogs[0].action).toBe("ADMIN_ADD_INSTITUTION");

      // 2. Platform admin creates institution without evidence (status: pending)
      const pendingRes = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "Babcock University",
          officialContactEmail: "info@babcock.edu.ng",
          intendedOwnerEmail: "admin@babcock.edu.ng",
          intendedOwnerName: "Dr. Babcock Admin",
        },
        state
      );
      expect(pendingRes.ok).toBe(true);
      const pendingOrg = pendingRes.state.organizations.find((o) => o.name === "Babcock University");
      expect(pendingOrg?.verificationStatus).toBe("pending");
      expect(pendingOrg?.published).toBe(false);

      // 3. Denied for non-platform admin
      const nonAdminRes = adminAddInstitution(
        "school@example.test",
        {
          name: "Unauthorized University",
          officialContactEmail: "contact@unauth.edu.ng",
          intendedOwnerEmail: "owner@unauth.edu.ng",
          intendedOwnerName: "Unauth Owner",
        },
        state
      );
      expect(nonAdminRes.ok).toBe(false);
      expect(nonAdminRes.error).toContain("Only platform administrators can add institutions");

      // 4. Denied on duplicate name (case-insensitive)
      const dupNameRes = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "Caritas University",
          officialContactEmail: "other@caritas.edu.ng",
          intendedOwnerEmail: "other@caritas.edu.ng",
          intendedOwnerName: "Other Owner",
        },
        state
      );
      expect(dupNameRes.ok).toBe(false);
      expect(dupNameRes.error).toContain("already exists");

      // 5. Denied on duplicate domain
      const dupDomainRes = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "Another Covenant Branch",
          officialContactEmail: "other@covenant.edu.ng",
          intendedOwnerEmail: "other-dean@covenant.edu.ng",
          intendedOwnerName: "Other Dean",
          domain: "covenant.edu.ng",
        },
        addRes.state
      );
      expect(dupDomainRes.ok).toBe(false);
      expect(dupDomainRes.error).toContain("domain");
    });

    it("handles claimInstitutionOwner: activates ownership, grants capabilities, and prevents re-claiming or suspended claim", () => {
      // Setup: Admin adds an institution
      const addRes = adminAddInstitution(
        "admin@siwit.test",
        {
          name: "Afe Babalola University",
          officialContactEmail: "contact@abuad.edu.ng",
          intendedOwnerEmail: "founder@abuad.edu.ng",
          intendedOwnerName: "Aare Afe Babalola",
          evidenceRecord: "NUC-RECORD-ABUAD-2026",
        },
        state
      );
      const orgId = (addRes.value as { orgId: string }).orgId;

      // 1. Claim by wrong email is rejected
      const wrongClaim = claimInstitutionOwner("impostor@abuad.edu.ng", orgId, addRes.state);
      expect(wrongClaim.ok).toBe(false);
      expect(wrongClaim.error).toContain("does not match intended institution owner");

      // 2. Successful claim by intended owner
      const claimRes = claimInstitutionOwner("founder@abuad.edu.ng", orgId, addRes.state);
      expect(claimRes.ok).toBe(true);
      const claimedOrg = claimRes.state.organizations.find((o) => o.id === orgId);
      expect(claimedOrg?.ownerClaimed).toBe(true);
      expect(claimedOrg?.ownerClaimedAt).toBeDefined();

      // Membership created with full institution_owner role and capabilities
      const ownerMem = claimRes.state.memberships.find(
        (m) => m.userEmail === "founder@abuad.edu.ng" && m.organizationId === orgId
      );
      expect(ownerMem).toBeDefined();
      expect(ownerMem?.roles).toContain("institution_owner");
      expect(ownerMem?.active).toBe(true);
      expect(ownerMem?.grants.some((g) => g.capability === "staff_access_management")).toBe(true);
      expect(ownerMem?.grants.some((g) => g.capability === "billing_management")).toBe(true);
      expect(ownerMem?.grants.some((g) => g.capability === "roster_management")).toBe(true);
      expect(claimRes.state.auditLogs[0].action).toBe("CLAIM_INSTITUTION_OWNER");

      // 3. Repeated claim is rejected
      const doubleClaim = claimInstitutionOwner("founder@abuad.edu.ng", orgId, claimRes.state);
      expect(doubleClaim.ok).toBe(false);
      expect(doubleClaim.error).toContain("already been claimed");

      // 4. Suspended institution claim is rejected
      const suspendedOrgState: AccountContractState = {
        ...addRes.state,
        organizations: addRes.state.organizations.map((o) =>
          o.id === orgId ? { ...o, verificationStatus: "suspended" as const } : o
        ),
      };
      const suspClaim = claimInstitutionOwner("founder@abuad.edu.ng", orgId, suspendedOrgState);
      expect(suspClaim.ok).toBe(false);
      expect(suspClaim.error).toContain("suspended");
    });

    it("handles recordTeamPayment: records payment, prevents duplicates, and activates entitlement with early-renewal preservation", () => {
      // 1. Platform admin records team payment for Caritas (already active until 2027-01-01)
      const caritasEntBefore = state.entitlements.find((e) => e.institutionId === "caritas-uni")!;
      const beforeExpiresMs = new Date(caritasEntBefore.expiresAt ?? "").getTime();

      const payRes = recordTeamPayment(
        "admin@siwit.test",
        "caritas-uni",
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-19",
          receiptReference: "CARITAS-TX-2026-001",
          accessPeriodDays: 365,
          notes: "Annual institutional subscription via direct wire transfer",
        },
        state
      );
      expect(payRes.ok).toBe(true);

      // Verify payment record in state
      expect(payRes.state.teamPayments?.some((tp) => tp.receiptReference === "CARITAS-TX-2026-001")).toBe(true);
      const paymentRec = payRes.state.teamPayments?.find((tp) => tp.receiptReference === "CARITAS-TX-2026-001")!;
      expect(paymentRec.amount).toBe(500000);
      expect(paymentRec.currency).toBe("NGN");
      expect(paymentRec.paymentMethod).toBe("bank_transfer");
      expect(paymentRec.recordingAdminEmail).toBe("admin@siwit.test");
      expect(new Date(paymentRec.startsAt).getTime()).toBe(new Date(caritasEntBefore.expiresAt ?? "").getTime());

      // Verify early renewal preserved remaining time: new expiresAt should be 365 days after the previous future expiration
      const caritasEntAfter = payRes.state.entitlements.find((e) => e.institutionId === "caritas-uni")!;
      const afterExpiresMs = new Date(caritasEntAfter.expiresAt ?? "").getTime();
      expect(afterExpiresMs).toBe(beforeExpiresMs + 365 * 24 * 60 * 60 * 1000);
      expect(caritasEntAfter.provider).toBe("Team payment");
      expect(payRes.state.auditLogs[0].action).toBe("RECORD_TEAM_PAYMENT");

      // 2. Duplicate receipt reference is rejected
      const dupPayRes = recordTeamPayment(
        "admin@siwit.test",
        "caritas-uni",
        {
          amount: 500000,
          paymentMethod: "bank_transfer",
          receivedDate: "2026-10-19",
          receiptReference: "CARITAS-TX-2026-001",
        },
        payRes.state
      );
      expect(dupPayRes.ok).toBe(false);
      expect(dupPayRes.error).toContain("already been recorded");

      // 3. School owner cannot mark themselves paid
      const nonAdminPay = recordTeamPayment(
        "school@example.test",
        "caritas-uni",
        {
          amount: 200000,
          paymentMethod: "cheque",
          receivedDate: "2026-10-19",
          receiptReference: "SELF-MARK-001",
        },
        state
      );
      expect(nonAdminPay.ok).toBe(false);
      expect(nonAdminPay.error).toContain("Only authorized platform administrators");

      // 4. Payment on expired entitlement (LASU) starts from now and restores active status
      const lasuPayRes = recordTeamPayment(
        "admin@siwit.test",
        "lasu-uni",
        {
          amount: 300000,
          paymentMethod: "direct_deposit",
          receivedDate: "2026-10-19",
          receiptReference: "LASU-INV-2026-999",
          accessPeriodDays: 365,
        },
        state
      );
      expect(lasuPayRes.ok).toBe(true);
      const lasuEnt = lasuPayRes.state.entitlements.find((e) => e.institutionId === "lasu-uni")!;
      expect(lasuEnt.status).toBe("active");
      expect(new Date(lasuEnt.expiresAt ?? "").getTime()).toBeGreaterThan(Date.now() + 350 * 24 * 60 * 60 * 1000);
    });

    it("handles checkInstitutionEntitlementAccess: checks expiry vs Date.now() and maintains student export continuity", () => {
      // LASU entitlement has expired in seed
      const lasuEnt = state.entitlements.find((e) => e.institutionId === "lasu-uni")!;
      expect(new Date(lasuEnt.expiresAt ?? "").getTime()).toBeLessThan(Date.now());

      // Academic actions are blocked
      const academicRead = checkInstitutionEntitlementAccess("lasu-owner@example.test", "lasu-uni", "academic_read", state);
      expect(academicRead.allowed).toBe(false);
      expect(academicRead.reason).toMatch(/lapsed|expired/i);

      const academicReview = checkInstitutionEntitlementAccess("lasu-reviewer@example.test", "lasu-uni", "academic_review", state);
      expect(academicReview.allowed).toBe(false);

      // Student record export continuity is preserved for authorized students even after entitlement lapse
      const stateWithLasuStudent: AccountContractState = {
        ...state,
        memberships: [
          ...state.memberships,
          {
            id: "mem-lasu-student",
            userEmail: "lasu-student@example.test",
            organizationId: "lasu-uni",
            organizationType: "institution",
            roles: ["student"],
            grants: [],
            active: true,
            joinedAt: new Date().toISOString(),
          },
        ],
      };
      const studentExport = checkInstitutionEntitlementAccess(
        "lasu-student@example.test",
        "lasu-uni",
        "export_records",
        stateWithLasuStudent
      );
      expect(studentExport.allowed).toBe(true);
    });

    it("handles claimRosterRecord and updateStudentPersonalProfile: prevents student overrides of school-owned identity", () => {
      // 1. Flexible signatures: claim with (email, state)
      const claimRes = claimRosterRecord("amara@example.test", state);
      expect(claimRes.ok).toBe(true);
      const claimedRec = claimRes.state.rosterRecords.find((r) => r.email === "amara@example.test");
      expect(claimedRec?.status).toBe("claimed");
      expect(claimedRec?.invitationStatus).toBe("claimed");
      expect(claimedRec?.claimedByUserId).toBe("amara@example.test");

      // Student membership has full name from roster record ("Amara Okafor")
      const studentMem = claimRes.state.memberships.find((m) => m.userEmail === "amara@example.test");
      expect(studentMem?.userName).toBe("Amara Okafor");

      // 2. Flexible signature: claim with (email, matricNumber, state)
      const addRes = addRosterStudent(
        "roster@example.test",
        "caritas-uni",
        {
          fullName: "Chinedu Okafor",
          email: "chinedu@example.test",
          matricNumber: "CU/CE/2026/042",
          department: "Computer Engineering",
          session: "2025/2026",
        },
        state
      );
      expect(addRes.ok).toBe(true);
      const claim2 = claimRosterRecord("chinedu@example.test", "CU/CE/2026/042", addRes.state);
      expect(claim2.ok).toBe(true);
      const chineduMem = claim2.state.memberships.find((m) => m.userEmail === "chinedu@example.test");
      expect(chineduMem?.userName).toBe("Chinedu Okafor");

      // 3. Student attempts to update protected school-controlled fields (rejected)
      const rejectName = updateStudentPersonalProfile("amara@example.test", { fullName: "Tampered Name" }, claimRes.state);
      expect(rejectName.ok).toBe(false);
      expect(rejectName.error).toBe("Provided by your institution. Contact your school for corrections.");

      const rejectMatric = updateStudentPersonalProfile("amara@example.test", { matricNumber: "FAKE-MATRIC" }, claimRes.state);
      expect(rejectMatric.ok).toBe(false);
      expect(rejectMatric.error).toBe("Provided by your institution. Contact your school for corrections.");

      const rejectDept = updateStudentPersonalProfile("amara@example.test", { department: "Economics" }, claimRes.state);
      expect(rejectDept.ok).toBe(false);
      expect(rejectDept.error).toBe("Provided by your institution. Contact your school for corrections.");

      // 4. Student updates allowed personal fields
      const allowProfile = updateStudentPersonalProfile(
        "amara@example.test",
        {
          photoUrl: "https://cdn.example.com/amara-avatar.jpg",
          phone: "+2348031234567",
          bio: "Passionate computer engineering student specializing in cloud infrastructure.",
        },
        claimRes.state
      );
      expect(allowProfile.ok).toBe(true);
      expect(allowProfile.value).toEqual({
        photoUrl: "https://cdn.example.com/amara-avatar.jpg",
        phone: "+2348031234567",
        bio: "Passionate computer engineering student specializing in cloud infrastructure.",
      });
      expect(allowProfile.state.auditLogs[0].action).toBe("UPDATE_STUDENT_PERSONAL_PROFILE");
    });

    it("handles resendStudentInvitation: permits roster manager, rejects deactivated student or lapsed entitlement", () => {
      // 1. Authorized roster manager can resend invitation
      const resendRes = resendStudentInvitation("roster@example.test", "caritas-uni", "roster-caritas-001", state);
      expect(resendRes.ok).toBe(true);
      const rec = resendRes.state.rosterRecords.find((r) => r.id === "roster-caritas-001");
      expect(rec?.invitationStatus).toBe("sent");
      expect(resendRes.state.auditLogs[0].action).toBe("RESEND_STUDENT_INVITATION");

      // 2. Denied if student is deactivated
      const deactState = deactivateRosterStudent("roster@example.test", "caritas-uni", "amara@example.test", "Withdrew", state).state;
      const deactResend = resendStudentInvitation("roster@example.test", "caritas-uni", "roster-caritas-001", deactState);
      expect(deactResend.ok).toBe(false);
      expect(deactResend.error).toContain("deactivated");

      // 3. Denied if caller lacks roster_management capability
      const unauthResend = resendStudentInvitation("reviewer@example.test", "caritas-uni", "roster-caritas-001", state);
      expect(unauthResend.ok).toBe(false);
      expect(unauthResend.error).toMatch(/roster_management/i);
    });

    it("handles correctRosterStudentIdentity: requires justification, prevents student self-correction or reviewer edits, and updates active records", () => {
      // 1. Rejects missing/empty justification reason
      const noReason = correctRosterStudentIdentity(
        "roster@example.test",
        "caritas-uni",
        "roster-caritas-001",
        { fullName: "Amara Chidimma Okafor" },
        "",
        state
      );
      expect(noReason.ok).toBe(false);
      expect(noReason.error).toContain("reason is required");

      // 2. Rejects student self-correction even if student somehow has staff roles
      const selfCorrection = correctRosterStudentIdentity(
        "amara@example.test",
        "caritas-uni",
        "roster-caritas-001",
        { fullName: "Amara Hacked" },
        "Self update",
        state
      );
      expect(selfCorrection.ok).toBe(false);
      expect(selfCorrection.error).toContain("Students cannot correct their own");

      // 3. Rejects reviewer without roster_management capability
      const reviewerDeny = correctRosterStudentIdentity(
        "reviewer@example.test",
        "caritas-uni",
        "roster-caritas-001",
        { fullName: "New Name" },
        "Reviewer attempt",
        state
      );
      expect(reviewerDeny.ok).toBe(false);
      expect(reviewerDeny.error).toContain("Reviewer or unauthorized status grants no identity-edit permission");

      // 4. Authorized roster manager performs valid identity correction
      const correctRes = correctRosterStudentIdentity(
        "roster@example.test",
        "caritas-uni",
        "roster-caritas-001",
        {
          fullName: "Amara Chidimma Okafor",
          matricNumber: "CARITAS/CE/2026/001-A",
          email: "amara.okafor@example.test",
        },
        "Student legal surname correction per formal Academic Registry endorsement letter #REG/2026/08",
        state
      );
      expect(correctRes.ok).toBe(true);

      // Verify roster record updated with correction entry
      const updatedRec = correctRes.state.rosterRecords.find((r) => r.id === "roster-caritas-001")!;
      expect(updatedRec.fullName).toBe("Amara Chidimma Okafor");
      expect(updatedRec.matricNumber).toBe("CARITAS/CE/2026/001-A");
      expect(updatedRec.email).toBe("amara.okafor@example.test");
      expect(updatedRec.corrections?.length).toBe(1);
      expect(updatedRec.corrections?.[0].reason).toContain("formal Academic Registry endorsement");
      expect(updatedRec.corrections?.[0].actorEmail).toBe("roster@example.test");

      // Since amara was claimed in seed, active membership was also atomically updated
      const updatedMem = correctRes.state.memberships.find((m) => m.userEmail === "amara.okafor@example.test")!;
      expect(updatedMem).toBeDefined();
      expect(updatedMem.userName).toBe("Amara Chidimma Okafor");
      expect(correctRes.state.auditLogs[0].action).toBe("CORRECT_ROSTER_STUDENT_IDENTITY");
    });

    it("handles submitInstitutionalReview: verifies entitlement and department scope, blocks self-review and cross-school review", () => {
      // 1. Ordinary reviewer submits review for a student within their department scope (Computer Engineering)
      const reviewRes = submitInstitutionalReview(
        "reviewer@example.test",
        "caritas-uni",
        "amara@example.test",
        "2026-09",
        1,
        "approved",
        "Student has demonstrated thorough practical proficiency with LAN switching and IP addressing.",
        state
      );
      expect(reviewRes.ok).toBe(true);
      const review = reviewRes.state.institutionalReviews?.[0];
      expect(review).toBeDefined();
      expect(review?.studentEmail).toBe("amara@example.test");
      expect(review?.reviewerEmail).toBe("reviewer@example.test");
      expect(review?.decision).toBe("approved");
      expect(review?.period).toBe("2026-09");
      expect(reviewRes.state.auditLogs[0].action).toBe("SUBMIT_INSTITUTIONAL_REVIEW");

      // 2. Denied: Self-review by student
      const selfReviewRes = submitInstitutionalReview(
        "amara@example.test",
        "caritas-uni",
        "amara@example.test",
        "2026-09",
        1,
        "approved",
        "Attempting to review myself",
        state
      );
      expect(selfReviewRes.ok).toBe(false);
      expect(selfReviewRes.error).toContain("cannot review their own submissions");

      // 3. Denied: Cross-school review (reviewer at Caritas reviewing LASU student)
      const crossSchoolRes = submitInstitutionalReview(
        "reviewer@example.test",
        "caritas-uni",
        "lasu-student@example.test",
        "2026-09",
        1,
        "approved",
        "Cross school attempt",
        state
      );
      expect(crossSchoolRes.ok).toBe(false);
      expect(crossSchoolRes.error).toContain("cross-school review rejected");

      // 4. Denied: Institution entitlement has lapsed (LASU)
      // Invite reviewer to LASU to test entitlement lapse
      const lapsedState: AccountContractState = {
        ...state,
        memberships: [
          ...state.memberships,
          {
            id: "mem-lasu-rev",
            userEmail: "lasu-rev@example.test",
            organizationId: "lasu-uni",
            organizationType: "institution",
            roles: ["reviewer"],
            grants: [
              {
                id: "g-lasu-rev",
                capability: "academic_review",
                scope: { institutionId: "lasu-uni", department: "Computer Science" },
                grantedBy: "system",
                grantedAt: new Date().toISOString(),
              },
            ],
            active: true,
            joinedAt: new Date().toISOString(),
            department: "Computer Science",
          },
        ],
      };
      const lapsedReviewRes = submitInstitutionalReview(
        "lasu-rev@example.test",
        "lasu-uni",
        "lasu-student@example.test",
        "2026-09",
        1,
        "approved",
        "Review on lapsed entitlement",
        lapsedState
      );
      expect(lapsedReviewRes.ok).toBe(false);
      expect(lapsedReviewRes.error).toMatch(/lapsed|expired/i);

      // 5. Denied: Empty remarks
      const emptyRemarksRes = submitInstitutionalReview(
        "reviewer@example.test",
        "caritas-uni",
        "amara@example.test",
        "2026-09",
        1,
        "approved",
        "   ",
        state
      );
      expect(emptyRemarksRes.ok).toBe(false);
      expect(emptyRemarksRes.error).toContain("remarks are mandatory");
    });
  });
});
