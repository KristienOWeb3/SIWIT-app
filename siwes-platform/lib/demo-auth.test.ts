import { describe, expect, it, beforeEach, vi } from "vitest";
import {
  DEMO_HELPER_USERS,
  STORAGE_KEY_SESSION,
  clearSession,
  createSessionFromMembership,
  findAccount,
  getUserMemberships,
  inviteAccount,
  loadSession,
  revokeAccount,
  routeFor,
  saveSession,
  seedAccounts,
  signUpAccount,
  type DemoSession,
} from "./demo-auth";
import {
  initialAccountContractState,
  loadContractState,
  STORAGE_KEY_CONTRACT,
  signUpAccount as contractSignUpAccount,
  claimInvitation,
  claimRosterRecord,
  type AccountContractState,
  type Invitation,
} from "./account-contract";

describe("SIWIT Authentication, Membership & Session Contract", () => {
  let state: AccountContractState;

  beforeEach(() => {
    state = initialAccountContractState();
    if (typeof localStorage !== "undefined") {
      localStorage.clear();
    }
  });

  // ========================================================================
  // 1. Legacy Directory Compatibility
  // ========================================================================
  describe("Legacy Account Directory Compatibility", () => {
    it("routes seeded emails to distinct roles", () => {
      const accounts = seedAccounts();
      expect(findAccount(accounts, "AMARA@example.test")?.role).toBe("student");
      expect(findAccount(accounts, "school@example.test")?.role).toBe("institution");
      expect(findAccount(accounts, "supervisor@example.test")?.role).toBe("supervisor");
    });

    it("lets an owner invite and revoke a branch supervisor", () => {
      const invited = inviteAccount(seedAccounts(), {
        email: "branch@example.test",
        role: "supervisor",
        name: "Branch mentor",
        branch: "Marina",
        access: "supervisor",
      });
      expect(findAccount(invited, "branch@example.test")?.branch).toBe("Marina");
      expect(findAccount(revokeAccount(invited, "branch@example.test"), "branch@example.test")).toBeUndefined();
    });

    it("keeps student sign-up tied to the institution roster", () => {
      const accounts = seedAccounts();
      expect(signUpAccount(accounts, "unknown@example.test", "student", [])).toBeNull();
      expect(signUpAccount(accounts, "new@example.test", "student", ["new@example.test"])?.at(-1)?.role).toBe("student");
    });
  });

  // ========================================================================
  // 2. Authoritative Route Resolution per Contract
  // ========================================================================
  describe("Authoritative routeFor mapping", () => {
    it("routes Student to /student", () => {
      expect(routeFor("student")).toBe("/student");
      expect(routeFor({ role: "student", access: "student" })).toBe("/student");
    });

    it("routes Institution Owner to /institution?view=owner", () => {
      expect(routeFor("institution_owner")).toBe("/institution?view=owner");
      expect(routeFor({ role: "institution_owner", access: "owner" })).toBe("/institution?view=owner");
    });

    it("routes all Institution Staff roles to /institution?view=staff", () => {
      expect(routeFor("staff_access_manager")).toBe("/institution?view=staff");
      expect(routeFor("reviewer")).toBe("/institution?view=staff");
      expect(routeFor("roster_manager")).toBe("/institution?view=staff");
      expect(routeFor("visiting_officer")).toBe("/institution?view=staff");
      expect(routeFor("announcement_publisher")).toBe("/institution?view=staff");
      expect(routeFor("template_editor")).toBe("/institution?view=staff");
      expect(routeFor("billing_manager")).toBe("/institution?view=staff");
      expect(routeFor({ role: "institution", access: "staff" })).toBe("/institution?view=staff");
    });

    it("routes Business Owner to /workplace?view=owner", () => {
      expect(routeFor("business_owner")).toBe("/workplace?view=owner");
      expect(routeFor({ role: "business_owner", access: "owner" })).toBe("/workplace?view=owner");
    });

    it("routes Business Scoped Managers and Staff to /workplace?view=staff", () => {
      expect(routeFor("district_access_manager")).toBe("/workplace?view=staff");
      expect(routeFor("location_access_manager")).toBe("/workplace?view=staff");
      expect(routeFor("branch_access_manager")).toBe("/workplace?view=staff");
      expect(routeFor("operations_staff")).toBe("/workplace?view=staff");
      expect(routeFor("intake_manager")).toBe("/workplace?view=staff");
    });

    it("routes Workplace Supervisor to /workplace?view=supervisor", () => {
      expect(routeFor("workplace_supervisor")).toBe("/workplace?view=supervisor");
      expect(routeFor({ role: "workplace_supervisor", access: "supervisor" })).toBe("/workplace?view=supervisor");
      expect(routeFor({ role: "supervisor", access: "supervisor" })).toBe("/workplace?view=supervisor");
    });

    it("routes Platform Admin to /admin", () => {
      expect(routeFor("platform_admin")).toBe("/admin");
      expect(routeFor({ role: "platform_admin", access: "owner" })).toBe("/admin");
      expect(routeFor({ role: "admin", access: "owner" })).toBe("/admin");
    });
  });

  // ========================================================================
  // 3. Multi-Membership Resolution & Tenant Isolation
  // ========================================================================
  describe("Multi-Membership Resolution (getUserMemberships)", () => {
    it("routes the business owner and named supervisor to their respective workspaces", () => {
      expect(getUserMemberships("coal-owner@example.test", state)).toMatchObject([
        { role: "business_owner", access: "owner", route: "/workplace?view=owner" },
      ]);
      expect(getUserMemberships("enugu-sup@example.test", state)).toMatchObject([
        { role: "workplace_supervisor", access: "supervisor", route: "/workplace?view=supervisor" },
      ]);
    });

    it("does not revive a revoked contract identity through the legacy helper directory", () => {
      const revoked = { ...state, memberships: state.memberships.map((member) => member.userEmail === "supervisor@example.test" ? { ...member, active: false } : member) };
      expect(getUserMemberships("supervisor@example.test", revoked)).toEqual([]);
    });

    it("migrates saved dual roles and invalidates a session for the dropped role", () => {
      const owner = state.memberships.find((m) => m.userEmail === "coal-owner@example.test")!;
      const supervisor = state.memberships.find((m) => m.userEmail === "enugu-sup@example.test")!;
      const staleSession = createSessionFromMembership(getUserMemberships(supervisor.userEmail, state)[0], owner.userEmail);
      const legacy: AccountContractState = {
        ...state,
        memberships: state.memberships.map((m) => m.id === owner.id ? {
          ...m, roles: ["business_owner", "workplace_supervisor"], grants: [...m.grants, ...supervisor.grants],
        } : m),
      };
      const data = new Map([[STORAGE_KEY_CONTRACT, JSON.stringify(legacy)], [STORAGE_KEY_SESSION, JSON.stringify(staleSession)]]);
      vi.stubGlobal("window", {});
      vi.stubGlobal("localStorage", { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => data.set(key, value) });
      try {
        const migrated = loadContractState();
        expect(migrated.memberships.find((m) => m.id === owner.id)).toMatchObject({ roles: ["business_owner"], grants: [] });
        expect(migrated.signOffs).toEqual(legacy.signOffs);
        expect(JSON.parse(data.get(STORAGE_KEY_CONTRACT)!)).toEqual(migrated);
        expect(loadSession()).toBeNull();
      } finally {
        vi.unstubAllGlobals();
      }
    });
    it("resolves single membership for students and owners", () => {
      const studentMems = getUserMemberships("amara@example.test", state);
      expect(studentMems.length).toBe(1);
      expect(studentMems[0].role).toBe("student");
      expect(studentMems[0].organizationName).toBe("Caritas University");
      expect(studentMems[0].route).toBe("/student");

      const ownerMems = getUserMemberships("school@example.test", state);
      expect(ownerMems.length).toBe(1);
      expect(ownerMems[0].role).toBe("institution_owner");
      expect(ownerMems[0].isOwner).toBe(true);
      expect(ownerMems[0].route).toBe("/institution?view=owner");
    });

    it("offers organization choices for the same role and denies unresolved conflicting account data", () => {
      const reviewer = state.memberships.find((m) => m.userEmail === "kristien@example.test")!;
      const sameRole = { ...reviewer, id: "reviewer-lasu", organizationId: "lasu-uni" };
      const multiOrg = { ...state, memberships: [...state.memberships, sameRole] };
      expect(getUserMemberships(reviewer.userEmail, multiOrg)).toMatchObject([
        { organizationId: "caritas-uni", role: "reviewer" },
        { organizationId: "lasu-uni", role: "reviewer" },
      ]);
      const incompatible = { ...sameRole, roles: ["roster_manager" as const] };
      expect(getUserMemberships(reviewer.userEmail, { ...state, memberships: [...state.memberships, incompatible] })).toEqual([]);
    });

    it("resolves Platform Admin (admin@siwit.test)", () => {
      const adminMems = getUserMemberships("admin@siwit.test", state);
      expect(adminMems.length).toBe(1);
      expect(adminMems[0].role).toBe("platform_admin");
      expect(adminMems[0].route).toBe("/admin");
    });

    it("returns empty array for unknown email", () => {
      const unknownMems = getUserMemberships("stranger@nowhere.test", state);
      expect(unknownMems).toEqual([]);
    });
  });

  // ========================================================================
  // 4. Session Persistence (siwapp-demo-session-v1)
  // ========================================================================
  describe("Session Storage (STORAGE_KEY_SESSION)", () => {
    it("stores and loads active session with all contract fields", () => {
      expect(STORAGE_KEY_SESSION).toBe("siwapp-demo-session-v1");

      const kristienMems = getUserMemberships("kristien-supervisor@example.test", state);
      const chosenMem = kristienMems.find((m) => m.organizationId === "lagoon-systems")!;
      const session = createSessionFromMembership(chosenMem, "kristien-supervisor@example.test");

      expect(session.email).toBe("kristien-supervisor@example.test");
      expect(session.orgId).toBe("lagoon-systems");
      expect(session.role).toBe("workplace_supervisor");
      expect(session.roleLabel).toBe("Workplace Supervisor");
      expect(session.access).toBe("supervisor");
      expect(session.dashboardRole).toBe("supervisor");

      saveSession(session);
      const loaded = loadSession();
      expect(loaded).toBeDefined();
      expect(loaded?.email).toBe("kristien-supervisor@example.test");
      expect(loaded?.orgId).toBe("lagoon-systems");
      expect(loaded?.role).toBe("workplace_supervisor");

      clearSession();
      expect(loadSession()).toBeNull();
    });
  });

  // ========================================================================
  // 5. Authority Demo Helpers
  // ========================================================================
  describe("Authority Demo Helpers List (DEMO_HELPER_USERS)", () => {
    it("contains the existing authority personas and a named small-business director", () => {
      expect(DEMO_HELPER_USERS).toHaveLength(11);
      expect(DEMO_HELPER_USERS.find((person) => person.email === "coal-owner@example.test")).toMatchObject({ name: "Chidinma Nwosu", role: "business_owner" });

      const map = new Map(DEMO_HELPER_USERS.map((u) => [u.email, u]));

      expect(map.get("amara@example.test")?.role).toBe("student");
      expect(map.get("school@example.test")?.role).toBe("institution_owner");
      expect(map.get("access-mgr@example.test")?.role).toBe("staff_access_manager");
      expect(map.get("reviewer@example.test")?.role).toBe("reviewer");
      expect(map.get("business@example.test")?.role).toBe("business_owner");
      expect(map.get("district-mgr@example.test")?.role).toBe("district_access_manager");
      expect(map.get("supervisor@example.test")?.role).toBe("workplace_supervisor");
      expect(map.get("kristien@example.test")?.email).toBe("kristien@example.test");
      expect(map.get("admin@siwit.test")?.role).toBe("platform_admin");
    });
  });

  // ========================================================================
  // 6. Public Registration Restrictions & Owner Account Creation
  // ========================================================================
  describe("Public Sign-Up Restrictions", () => {
    it("permits registration for Institution with domain and applicant name", () => {
      const reg = contractSignUpAccount(
        "director@futminna.edu.ng",
        "institution",
        "Federal University of Technology Minna",
        state,
        {
          website: "https://futminna.edu.ng",
          applicantName: "Prof. K. Bala",
          officialEmail: "director@futminna.edu.ng",
        }
      );

      expect(reg.ok).toBe(true);
      const newOrg = reg.state.organizations.find((o) => o.ownerEmail === "director@futminna.edu.ng");
      expect(newOrg).toBeDefined();
      expect(newOrg?.verificationStatus).toBe("pending");
      expect(newOrg?.metadata?.website).toBe("https://futminna.edu.ng");
      expect(newOrg?.metadata?.applicantAuthority).toBe("Prof. K. Bala");

      const mem = reg.state.memberships.find((m) => m.userEmail === "director@futminna.edu.ng");
      expect(mem?.roles).toContain("institution_owner");
      expect(mem?.userName).toBe("Prof. K. Bala");
    });

    it("permits registration for Business with physical address and website", () => {
      const reg = contractSignUpAccount(
        "training@zenithtech.ng",
        "business",
        "Zenith Tech Labs",
        state,
        {
          website: "https://zenithtech.ng",
          physicalAddress: "Plot 24 Adeola Odeku, Victoria Island, Lagos",
          applicantName: "Engr. Fatima Bello",
        }
      );

      expect(reg.ok).toBe(true);
      const newOrg = reg.state.organizations.find((o) => o.ownerEmail === "training@zenithtech.ng");
      expect(newOrg).toBeDefined();
      expect(newOrg?.verificationStatus).toBe("pending");
      expect(newOrg?.metadata?.physicalAddress).toBe("Plot 24 Adeola Odeku, Victoria Island, Lagos");
      expect(newOrg?.units[0]?.isTrainingSite).toBe(true);
    });

    it("rejects public registration for student or supervisor roles", () => {
      // @ts-expect-error verifying runtime rejection of student public sign-up
      const resStudent = contractSignUpAccount("student@school.test", "student", "Student Org", state);
      expect(resStudent.ok).toBe(false);
      expect(resStudent.error).toContain("Public registration is only permitted for Institution or Business");

      // @ts-expect-error verifying runtime rejection of supervisor public sign-up
      const resSup = contractSignUpAccount("sup@biz.test", "supervisor", "Sup Org", state);
      expect(resSup.ok).toBe(false);
    });
  });

  // ========================================================================
  // 7. First Access & Activation Flows
  // ========================================================================
  describe("First Access & Activation Claims", () => {
    it("allows invited staff to claim their pending invitation", () => {
      const invite = state.invitations.find((i) => i.recipientEmail === "invited-staff@example.test");
      expect(invite).toBeDefined();
      expect(invite?.status).toBe("pending");

      const claimRes = claimInvitation("invited-staff@example.test", invite!.token, state);
      expect(claimRes.ok).toBe(true);

      const mem = claimRes.state.memberships.find((m) => m.userEmail === "invited-staff@example.test");
      expect(mem).toBeDefined();
      expect(mem?.roles).toContain("operations_staff");
      expect(mem?.active).toBe(true);
    });

    it("rejects claim on expired invitation", () => {
      const expiredInvite = state.invitations.find((i) => i.recipientEmail === "lead.analyst@saheldataworks.ng");
      expect(expiredInvite).toBeDefined();

      const claimRes = claimInvitation("lead.analyst@saheldataworks.ng", expiredInvite!.token, state);
      expect(claimRes.ok).toBe(false);
      expect(claimRes.error).toContain("expired");
    });

    it("rejects claim on revoked invitation", () => {
      const revokedInvite = state.invitations.find((i) => i.recipientEmail === "revoked-invite@example.test");
      expect(revokedInvite).toBeDefined();

      const claimRes = claimInvitation("revoked-invite@example.test", revokedInvite!.token, state);
      expect(claimRes.ok).toBe(false);
      expect(claimRes.error).toContain("no longer pending");
    });

    it("allows rostered student at verified institution to claim their student account", () => {
      const stateWithEligible: AccountContractState = {
        ...state,
        rosterRecords: [
          {
            fullName: "New Student",
            email: "newstudent@caritas.test",
            matricNumber: "CARITAS/EE/2026/999",
            department: "Electrical Engineering",
            session: "2025/2026",
            institutionId: "caritas-uni",
            status: "eligible",
          },
          ...state.rosterRecords,
        ],
      };

      const claimRes = claimRosterRecord("newstudent@caritas.test", "CARITAS/EE/2026/999", stateWithEligible);
      expect(claimRes.ok).toBe(true);

      const updatedRecord = claimRes.state.rosterRecords.find((r) => r.email === "newstudent@caritas.test");
      expect(updatedRecord?.status).toBe("claimed");
    });

    it("rejects roster claim if the institution is not verified (e.g. Eastern Poly)", () => {
      const claimRes = claimRosterRecord("zainab@example.test", "POLY/EE/2026/003", state);
      expect(claimRes.ok).toBe(false);
      expect(claimRes.error).toContain("Institution is not verified");
    });
  });
});
