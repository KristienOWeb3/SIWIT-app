import {
  type AccountContractState,
  type EntityType,
  type GrantScope,
  type RolePreset,
  ROLE_LABELS,
  hasBusinessCapability,
  loadContractState,
} from "./account-contract";

export type AccountRole = "student" | "supervisor" | "institution" | "admin";
export type AccountAccess = "owner" | "manager" | "staff" | "supervisor" | "student";

export type DemoAccount = {
  email: string;
  role: AccountRole;
  name: string;
  access: AccountAccess;
  branch?: string;
  active: boolean;
};

export const STORAGE_KEY_SESSION = "siwapp-demo-session-v1";
const STORAGE_KEY_ACCOUNTS = "siwapp-demo-accounts-v1";

export const emailOf = (value: string): string => value.trim().toLowerCase();

export interface DemoSession {
  email: string;
  orgId: string;
  orgName?: string;
  role: RolePreset | AccountRole;
  roleLabel: string;
  access: AccountAccess;
  scope?: GrantScope | string;
  branch?: string;
  dashboardRole?: "student" | "supervisor" | "institution" | "admin";
  signedInAt: string;
}

export interface ResolvedMembership {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationType: EntityType;
  verificationStatus: string;
  role: RolePreset;
  roleLabel: string;
  access: AccountAccess;
  scopeSummary: string;
  scope: GrantScope;
  branchName?: string;
  route: string;
  isOwner: boolean;
}

export interface DemoHelperAccount {
  email: string;
  label: string;
  name: string;
  orgName: string;
  role: RolePreset;
  roleLabel: string;
  description: string;
}

/**
 * Authority demo accounts, including a small-business director, for quick switching and testing:
 * Fully specified in the SIWIT account access contract.
 */
export const DEMO_HELPER_USERS: DemoHelperAccount[] = [
  {
    email: "amara@example.test",
    label: "Student",
    name: "Amara Okafor",
    orgName: "Caritas University",
    role: "student",
    roleLabel: ROLE_LABELS.student,
    description: "Rostered student logging daily training & attendance claims",
  },
  {
    email: "school@example.test",
    label: "Institution Owner",
    name: "Caritas SIWES Director",
    orgName: "Caritas University",
    role: "institution_owner",
    roleLabel: ROLE_LABELS.institution_owner,
    description: "Head of SIWES managing departments, staff & published templates",
  },
  {
    email: "access-mgr@example.test",
    label: "Staff Access Mgr",
    name: "Engineering Staff Access Manager",
    orgName: "Caritas University",
    role: "staff_access_manager",
    roleLabel: ROLE_LABELS.staff_access_manager,
    description: "Delegated faculty manager appointing & removing ordinary reviewers",
  },
  {
    email: "reviewer@example.test",
    label: "Institution Reviewer",
    name: "Academic Reviewer",
    orgName: "Caritas University",
    role: "reviewer",
    roleLabel: ROLE_LABELS.reviewer,
    description: "Department reviewer reading logbooks & giving final report marks",
  },
  {
    email: "coal-owner@example.test",
    label: "Director & Supervisor",
    name: "Chidinma Nwosu",
    orgName: "Coal City Digital Studio",
    role: "workplace_supervisor",
    roleLabel: "Director & Supervisor",
    description: "One named account: business settings, Add supervisee and weekly reviews",
  },
  {
    email: "business@example.test",
    label: "Business Owner",
    name: "Lagoon Systems Owner",
    orgName: "Lagoon Systems Lab",
    role: "business_owner",
    roleLabel: ROLE_LABELS.business_owner,
    description: "Business owner inviting named supervisors and managing workplace settings",
  },
  {
    email: "district-mgr@example.test",
    label: "District Manager",
    name: "Lagos District Access Manager",
    orgName: "Lagoon Systems Lab",
    role: "district_access_manager",
    roleLabel: ROLE_LABELS.district_access_manager,
    description: "Senior manager delegating location & branch access within district",
  },
  {
    email: "supervisor@example.test",
    label: "Branch Supervisor",
    name: "Ikeja Workplace Supervisor",
    orgName: "Lagoon Systems Lab",
    role: "workplace_supervisor",
    roleLabel: ROLE_LABELS.workplace_supervisor,
    description: "Assigned supervisor confirming dated attendance & signing entries",
  },
  {
    email: "kristien@example.test",
    label: "Multi-Role User",
    name: "Kristien Reviewer & Supervisor",
    orgName: "Caritas Uni + Lagoon Systems",
    role: "reviewer",
    roleLabel: "Reviewer & Workplace Supervisor",
    description: "Holds 2 distinct memberships in 2 independent organizations",
  },
  {
    email: "admin@siwit.test",
    label: "Platform Admin",
    name: "Platform Verification Administrator",
    orgName: "SIWIT Platform",
    role: "platform_admin",
    roleLabel: ROLE_LABELS.platform_admin,
    description: "System verifier reviewing CAC/Senate evidence & audit history",
  },
];

/**
 * Seed accounts kept for backward compatibility with legacy demo tests and dashboards.
 */
export function seedAccounts(): DemoAccount[] {
  return [
    { email: "amara@example.test", role: "student", name: "Amara Okafor", access: "student", active: true },
    { email: "school@example.test", role: "institution", name: "Institution owner", access: "owner", active: true },
    { email: "staff@example.test", role: "institution", name: "School staff", access: "staff", active: true },
    { email: "business@example.test", role: "supervisor", name: "Workplace owner", access: "owner", active: true },
    { email: "coal-owner@example.test", role: "supervisor", name: "Chidinma Nwosu", access: "owner", active: true },
    { email: "supervisor@example.test", role: "supervisor", name: "Branch supervisor", access: "supervisor", branch: "Enugu office", active: true },
    { email: "access-mgr@example.test", role: "institution", name: "Staff Access Manager", access: "manager", active: true },
    { email: "reviewer@example.test", role: "institution", name: "Academic Reviewer", access: "staff", active: true },
    { email: "district-mgr@example.test", role: "supervisor", name: "District Manager", access: "manager", branch: "Lagos District", active: true },
    { email: "kristien@example.test", role: "supervisor", name: "Kristien Reviewer & Supervisor", access: "supervisor", branch: "Ikeja Branch", active: true },
    { email: "admin@siwit.test", role: "admin", name: "Platform Admin", access: "owner", active: true },
  ];
}

export function findAccount(accounts: DemoAccount[], email: string) {
  return accounts.find((account) => account.email === emailOf(email) && account.active);
}

export function inviteAccount(accounts: DemoAccount[], input: Omit<DemoAccount, "active">): DemoAccount[] {
  const account = { ...input, email: emailOf(input.email), active: true };
  return [...accounts.filter((item) => item.email !== account.email), account];
}

export function revokeAccount(accounts: DemoAccount[], email: string): DemoAccount[] {
  return accounts.map((account) => (account.email === emailOf(email) ? { ...account, active: false } : account));
}

export function signUpAccount(
  accounts: DemoAccount[],
  email: string,
  role: AccountRole,
  studentEmails: string[]
): DemoAccount[] | null {
  const normalized = emailOf(email);
  if (role === "student" && !studentEmails.some((item) => emailOf(item) === normalized)) return null;
  if (role === "supervisor") return null; // Business owners invite named supervisors.
  if (accounts.some((item) => item.email === normalized)) return null;
  return inviteAccount(accounts, {
    email: normalized,
    role,
    name: role === "student" ? "Student" : "Institution owner",
    access: role === "student" ? "student" : "owner",
  });
}

export function loadAccounts(): DemoAccount[] {
  if (typeof window === "undefined") return seedAccounts();
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY_ACCOUNTS) ?? "null");
    if (Array.isArray(stored)) {
      return (stored as DemoAccount[]).map((account) =>
        account.name === "Business owner" ? { ...account, name: "Workplace owner" } : account
      );
    }
  } catch {
    /* Use seeded demo accounts if storage is unavailable. */
  }
  return seedAccounts();
}

export function saveAccounts(accounts: DemoAccount[]) {
  try {
    localStorage.setItem(STORAGE_KEY_ACCOUNTS, JSON.stringify(accounts));
  } catch {
    /* Demo remains usable in memory. */
  }
}

/**
 * Route resolution mapping per the SIWIT account access contract:
 * - Student -> /student
 * - Institution Owner -> /institution?view=owner
 * - Institution Staff -> /institution?view=staff
 * - Business Owner -> /workplace?view=owner
 * - Business Staff -> /workplace?view=staff
 * - Workplace Supervisor -> /workplace?view=supervisor
 * - Platform Admin -> /admin
 */
export function routeFor(
  target:
    | RolePreset
    | DemoAccount
    | DemoSession
    | ResolvedMembership
    | { role?: string; access?: string; view?: string }
    | string
): string {
  if (typeof target === "string") {
    const r = target as RolePreset;
    switch (r) {
      case "student":
        return "/student";
      case "institution_owner":
        return "/institution?view=owner";
      case "staff_access_manager":
      case "roster_manager":
      case "reviewer":
      case "visiting_officer":
      case "announcement_publisher":
      case "template_editor":
      case "billing_manager":
        return "/institution?view=staff";
      case "business_owner":
        return "/workplace?view=owner";
      case "district_access_manager":
      case "location_access_manager":
      case "branch_access_manager":
      case "operations_staff":
      case "intake_manager":
        return "/workplace?view=staff";
      case "workplace_supervisor":
        return "/workplace?view=supervisor";
      case "platform_admin":
        return "/admin";
      default:
        return "/workplace";
    }
  }

  const role = target.role;
  const access = (target as { access?: string }).access;

  // Check specific contract RolePresets first
  if (role === "student") return "/student";
  if (role === "institution_owner") return "/institution?view=owner";
  if (
    role === "staff_access_manager" ||
    role === "roster_manager" ||
    role === "reviewer" ||
    role === "visiting_officer" ||
    role === "announcement_publisher" ||
    role === "template_editor" ||
    role === "billing_manager"
  ) {
    return "/institution?view=staff";
  }
  if (role === "business_owner") return "/workplace?view=owner";
  if (
    role === "district_access_manager" ||
    role === "location_access_manager" ||
    role === "branch_access_manager" ||
    role === "operations_staff" ||
    role === "intake_manager"
  ) {
    return "/workplace?view=staff";
  }
  if (role === "workplace_supervisor") return "/workplace?view=supervisor";
  if (role === "platform_admin") return "/admin";

  // Legacy DemoAccount fallback
  if (role === "institution") {
    if ((target as { view?: string }).view === "owner") return "/institution?view=owner";
    if ((target as { view?: string }).view === "staff") return "/institution?view=staff";
    return access === "staff" || access === "manager" ? "/institution?view=staff" : "/institution?view=owner";
  }
  if (role === "supervisor") {
    if (access === "owner") return "/workplace?view=owner";
    if (access === "staff" || access === "manager") return "/workplace?view=staff";
    return "/workplace?view=supervisor";
  }
  if (role === "admin") return "/admin";

  return "/workplace";
}

/**
 * Resolves all active memberships for a user email from contract state.
 * Returns organization details, role label, and routing target.
 */
export function getUserMemberships(email: string, customState?: AccountContractState): ResolvedMembership[] {
  const normEmail = emailOf(email);
  if (!normEmail) return [];

  const state = customState ?? loadContractState();

  // Special case: Platform Admin
  if (normEmail === "admin@siwit.test") {
    return [
      {
        id: "mem-admin",
        organizationId: "platform",
        organizationName: "SIWIT Platform Administration",
        organizationType: "institution",
        verificationStatus: "verified",
        role: "platform_admin",
        roleLabel: ROLE_LABELS.platform_admin,
        access: "owner",
        scopeSummary: "System-wide Platform Administration",
        scope: {},
        route: "/admin",
        isOwner: true,
      },
    ];
  }

  const activeMemberships = state.memberships.filter(
    (m) => emailOf(m.userEmail) === normEmail && m.active
  );

  const results: ResolvedMembership[] = [];

  for (const mem of activeMemberships) {
    const org = state.organizations.find((o) => o.id === mem.organizationId);
    const orgName = org?.name ?? mem.organizationId;
    const isOwner = org ? emailOf(org.ownerEmail) === normEmail : false;
    const personalSupervisionSite = org?.type === "business" ? org.units.find((site) =>
      hasBusinessCapability(state, normEmail, org.id, "sign_logbook", site.id) &&
      hasBusinessCapability(state, normEmail, org.id, "accept_and_supervise", site.id)
    ) : undefined;

    // Primary role
    const primaryRole: RolePreset = isOwner
      ? org?.type === "business"
        ? "business_owner"
        : "institution_owner"
      : mem.roles[0] ?? (org?.type === "business" ? "operations_staff" : "reviewer");

    // Access tier mapping
    let access: AccountAccess = "staff";
    if (isOwner || primaryRole === "institution_owner" || primaryRole === "business_owner") {
      access = "owner";
    } else if (
      primaryRole === "district_access_manager" ||
      primaryRole === "location_access_manager" ||
      primaryRole === "branch_access_manager" ||
      primaryRole === "staff_access_manager"
    ) {
      access = "manager";
    } else if (primaryRole === "workplace_supervisor") {
      access = "supervisor";
    } else if (primaryRole === "student") {
      access = "student";
    }

    // Friendly scope summary
    let scopeSummary = "Full Organization Scope";
    let branchName: string | undefined;

    if (mem.department) {
      scopeSummary = `Department: ${mem.department}`;
    } else if (mem.unitId && org?.units) {
      const unit = org.units.find((u) => u.id === mem.unitId);
      if (unit) {
        scopeSummary = `${unit.type === "district" ? "District" : unit.type === "location" ? "Location" : "Branch"}: ${unit.name}`;
        if (unit.type === "branch") branchName = unit.name;
      }
    } else if (mem.grants.length > 0) {
      const grantWithUnit = mem.grants.find((g) => g.scope.unitId || g.scope.branchId || g.scope.department);
      if (grantWithUnit?.scope.department) {
        scopeSummary = `Department: ${grantWithUnit.scope.department}`;
      } else if (grantWithUnit?.scope.unitId || grantWithUnit?.scope.branchId) {
        const uId = grantWithUnit.scope.unitId || grantWithUnit.scope.branchId;
        const unit = org?.units.find((u) => u.id === uId);
        if (unit) {
          scopeSummary = `${unit.name} (${unit.type})`;
          if (unit.type === "branch") branchName = unit.name;
        }
      }
    }

    results.push({
      id: mem.id,
      organizationId: mem.organizationId,
      organizationName: orgName,
      organizationType: org?.type ?? mem.organizationType ?? "business",
      verificationStatus: org?.verificationStatus ?? "verified",
      role: primaryRole,
      roleLabel: isOwner && personalSupervisionSite ? "Director & Supervisor" : ROLE_LABELS[primaryRole] ?? primaryRole,
      access,
      scopeSummary,
      scope: personalSupervisionSite ? { businessId: org?.id, unitId: personalSupervisionSite.id, branchId: personalSupervisionSite.id } : mem.grants[0]?.scope ?? {},
      branchName,
      route: isOwner && personalSupervisionSite ? "/workplace?view=supervisor" : routeFor(primaryRole),
      isOwner,
    });
  }

  // Fallback: check legacy demo accounts if no contract membership was created yet
  if (results.length === 0 && !state.memberships.some((member) => emailOf(member.userEmail) === normEmail) && !state.rosterRecords.some((record) => emailOf(record.email) === normEmail && record.status === "deactivated")) {
    const legacy = findAccount(loadAccounts(), normEmail);
    if (legacy) {
      const primaryRole: RolePreset =
        legacy.role === "student"
          ? "student"
          : legacy.role === "institution"
          ? legacy.access === "owner"
            ? "institution_owner"
            : "reviewer"
          : legacy.access === "owner"
          ? "business_owner"
          : legacy.access === "manager"
          ? "branch_access_manager"
          : "workplace_supervisor";

      results.push({
        id: `legacy-${legacy.email}`,
        organizationId: legacy.role === "institution" ? "caritas-uni" : "lagoon-systems",
        organizationName: legacy.role === "institution" ? "Caritas University" : "Lagoon Systems Lab",
        organizationType: legacy.role === "institution" ? "institution" : "business",
        verificationStatus: "verified",
        role: primaryRole,
        roleLabel: ROLE_LABELS[primaryRole] ?? legacy.role,
        access: legacy.access,
        scopeSummary: legacy.branch ? `Branch: ${legacy.branch}` : "Organization-wide",
        scope: legacy.branch ? { branchId: legacy.branch } : {},
        branchName: legacy.branch,
        route: routeFor(legacy),
        isOwner: legacy.access === "owner",
      });
    }
  }

  return results;
}

/**
 * Creates an authoritative DemoSession from a selected ResolvedMembership.
 */
export function createSessionFromMembership(membership: ResolvedMembership, email: string): DemoSession {
  const dashboardRole =
    membership.role === "student"
      ? "student"
      : membership.organizationType === "institution"
      ? "institution"
      : membership.role === "platform_admin"
      ? "admin"
      : "supervisor";

  return {
    email: emailOf(email),
    orgId: membership.organizationId,
    orgName: membership.organizationName,
    role: membership.role,
    roleLabel: membership.roleLabel,
    access: membership.access,
    scope: membership.scope,
    branch: membership.branchName,
    dashboardRole,
    signedInAt: new Date().toISOString(),
  };
}

let inMemorySession: DemoSession | null = null;

export function saveSession(session: DemoSession): void {
  inMemorySession = session;
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY_SESSION, JSON.stringify(session));
    } catch {
      /* Optional browser persistence. */
    }
  }
}

export function loadSession(): DemoSession | null {
  if (typeof localStorage !== "undefined") {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SESSION);
      if (raw) return JSON.parse(raw) as DemoSession;
    } catch {
      /* fall back to inMemorySession */
    }
  }
  return inMemorySession;
}

export function clearSession(): void {
  inMemorySession = null;
  if (typeof localStorage !== "undefined") {
    try {
      localStorage.removeItem(STORAGE_KEY_SESSION);
    } catch {
      /* Ignore. */
    }
  }
}
