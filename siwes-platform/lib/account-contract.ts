/**
 * SIWIT Account, Verification and Delegated-Access Contract Engine
 * Authoritative implementation of product requirements updated 30 September 2026.
 *
 * Implements:
 * - Domain types, capabilities, role presets and acyclic business unit trees
 * - Platform admin verification lifecycle (approve, return, reject, suspend, restore)
 * - Institution and business hierarchical role delegation and scoped removal
 * - Strict tenant, scope, intake, supervisor assignment and sign-off boundaries
 * - Date-based attendance claims (NO arrival time!) and revision tracking
 * - Institution entitlement / billing lapse rules (preserves student/supervisor core work)
 * - Handover task generation and exception resolution on supervisor revocation
 * - Last owner protection and race-condition safety
 */

import { DAILY_ENTRY_MAX_CHARS } from "./entry-limits";
import {
  TemplateDefinition,
  TemplateLifecycleStatus,
  TemplateApprovalStatus,
  AssessmentConfig,
  TemplateSection,
  TemplateBranding,
  TemplateSourceReference,
  CARITAS_V1_TEMPLATE,
  SIWIT_STANDARD_V1_TEMPLATE,
  APEX_TECH_V1_TEMPLATE,
} from "./template-registry";

export type {
  TemplateDefinition,
  TemplateLifecycleStatus,
  TemplateApprovalStatus,
  AssessmentConfig,
  TemplateSection,
  TemplateBranding,
  TemplateSourceReference,
};

export type VerificationState = "pending" | "returned" | "verified" | "rejected" | "suspended";

export type EntityType = "institution" | "business";

export type BusinessUnitType = "district" | "location" | "branch";

export type BusinessCapability =
  | "manage_units"
  | "delegate_managers"
  | "manage_staff"
  | "grant_supervisor"
  | "remove_supervisor"
  | "intake"
  | "assignment"
  | "accept_and_supervise"
  | "sign_logbook"
  | "transfer_ownership";

export type InstitutionCapability =
  | "staff_access_management"
  | "roster_management"
  | "academic_review"
  | "visiting_officer"
  | "announcement_publish"
  | "template_edit"
  | "template_publish"
  | "billing_management"
  | "transfer_ownership";

export type PlatformCapability =
  | "verify_organization"
  | "suspend_organization"
  | "restore_organization"
  | "audit_view";

export type StudentCapability =
  | "submit_work"
  | "claim_attendance"
  | "request_placement"
  | "export_records";

export type Capability = BusinessCapability | InstitutionCapability | PlatformCapability | StudentCapability;

export type InstitutionRolePreset =
  | "institution_owner"
  | "staff_access_manager"
  | "roster_manager"
  | "reviewer"
  | "visiting_officer"
  | "announcement_publisher"
  | "template_editor"
  | "billing_manager";

export type BusinessRolePreset =
  | "business_owner"
  | "district_access_manager"
  | "location_access_manager"
  | "branch_access_manager"
  | "operations_staff"
  | "intake_manager"
  | "workplace_supervisor";

export type RolePreset =
  | InstitutionRolePreset
  | BusinessRolePreset
  | "student"
  | "platform_admin";

export const ROLE_LABELS: Record<RolePreset, string> = {
  institution_owner: "Institution Owner",
  staff_access_manager: "Staff Access Manager",
  roster_manager: "Roster Manager",
  reviewer: "Reviewer",
  visiting_officer: "Visiting Officer",
  announcement_publisher: "Announcement Publisher",
  template_editor: "Template Editor",
  billing_manager: "Billing Manager",
  business_owner: "Business Owner",
  district_access_manager: "District Access Manager",
  location_access_manager: "Location Access Manager",
  branch_access_manager: "Branch Access Manager",
  operations_staff: "Operations Staff",
  intake_manager: "Intake Manager / Assignment Coordinator",
  workplace_supervisor: "Workplace Supervisor",
  student: "Student",
  platform_admin: "Platform Verification Admin",
};

/**
 * Seniority tiers for role management guardrails:
 * Lower number = higher seniority.
 * Managers can only appoint/remove roles at strictly higher tier numbers (subordinates).
 */
export const ROLE_TIERS: Record<RolePreset, number> = {
  institution_owner: 1,
  business_owner: 1,
  platform_admin: 1,
  district_access_manager: 2,
  location_access_manager: 3,
  branch_access_manager: 4,
  staff_access_manager: 4,
  intake_manager: 5,
  operations_staff: 5,
  workplace_supervisor: 5,
  reviewer: 5,
  roster_manager: 5,
  visiting_officer: 5,
  announcement_publisher: 5,
  template_editor: 5,
  billing_manager: 5,
  student: 6,
};

export interface GrantScope {
  businessId?: string;
  institutionId?: string;
  unitId?: string;
  includeDescendants?: boolean;
  department?: string;
  session?: string;
  studentId?: string;
  branchId?: string;
}

export interface Grant {
  id: string;
  capability: Capability;
  scope: GrantScope;
  grantedBy: string;
  grantedAt: string;
  allowedSubordinateRoles?: RolePreset[];
}

export interface Membership {
  id: string;
  userEmail: string;
  userName?: string;
  organizationId: string;
  organizationType: EntityType;
  roles: RolePreset[];
  grants: Grant[];
  active: boolean;
  joinedAt: string;
  unitId?: string;
  department?: string;
}

export interface BusinessUnit {
  id: string;
  businessId: string;
  name: string;
  type: BusinessUnitType;
  parentId?: string | null;
  address?: string;
  isTrainingSite?: boolean;
}

export interface VerificationRecord {
  adminEmail: string;
  decision: VerificationState;
  reason: string;
  evidence: string;
  timestamp: string;
}

export interface EntityInspectionMetadata {
  organizationSize?: "Small" | "Medium" | "Large";
  trainingModel?: "internship" | "learning_centre" | "both";
  admissionsOpen?: boolean;
  cacNumber?: string;
  website?: string;
  businessEmail?: string;
  physicalAddress?: string;
  mapReference?: string;
  trainingActivities?: string[];
  applicantAuthority?: string;
  schoolDomain?: string;
  institutionAuthorityRecord?: string;
  intendedOwnerName?: string;
  officialContactEmail?: string;
  flaggedDuplicate?: boolean;
  duplicateNotes?: string;
}

export interface Organization {
  id: string;
  name: string;
  type: EntityType;
  ownerEmail: string;
  verificationStatus: VerificationState;
  verificationHistory: VerificationRecord[];
  units: BusinessUnit[];
  departments: string[];
  capacityLimit?: number;
  published?: boolean;
  metadata?: EntityInspectionMetadata;
  createdByAdminEmail?: string;
  intendedOwnerEmail?: string;
  intendedOwnerName?: string;
  officialContactEmail?: string;
  ownerClaimed?: boolean;
  ownerClaimedAt?: string;
  assignedTemplateId?: string;
}

export interface SupervisorAssignment {
  id: string;
  supervisorEmail: string;
  studentEmail: string;
  businessId: string;
  branchId: string;
  periodStart: string; // YYYY-MM-DD
  periodEnd: string;   // YYYY-MM-DD
  status: "pending" | "accepted" | "closed" | "transferred";
  assignedBy: string;
  assignedAt: string;
  acceptedAt?: string;
  closedAt?: string;
  closedReason?: string;
}

export interface HandoverTask {
  id: string;
  businessId: string;
  branchId: string;
  studentEmail: string;
  previousSupervisorEmail: string;
  entryDate: string;
  reason: string;
  status: "pending" | "resolved";
  replacementSupervisorEmail?: string;
  exceptionDecision?: {
    decidedBy: string;
    decision: "approve" | "reject" | "reassign";
    notes: string;
    decidedAt: string;
  };
  createdAt: string;
}

export interface AttendanceClaim {
  id: string;
  studentEmail: string;
  businessId: string;
  branchId: string;
  date: string; // YYYY-MM-DD
  status: "pending" | "confirmed" | "disputed";
  note?: string;
  confirmedBy?: string;
  confirmedAt?: string;
}

export interface DailyEntryRevision {
  version: number;
  summary: string;
  skills: string;
  proposedAt: string;
  proposedBy: string;
  status: "draft" | "submitted" | "needs_changes" | "approved";
  feedback?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export interface DailyEntry {
  id: string;
  studentEmail: string;
  date: string; // YYYY-MM-DD
  summary: string; // up to DAILY_ENTRY_MAX_CHARS (500) characters
  skills: string;
  status: "draft" | "submitted" | "needs_changes" | "approved";
  version: number;
  feedback?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  revisions: DailyEntryRevision[];
}

export interface SignOff {
  id: string;
  signerEmail: string;
  signerName: string;
  role: RolePreset | string;
  signedAt: string;
  contentHash: string;
  assignmentId: string;
  studentEmail: string;
  weekStart?: string;
  remark?: string;
}

export interface DateRange {
  start: string; // YYYY-MM-DD
  end: string;   // YYYY-MM-DD
}

export interface Placement {
  id: string;
  studentEmail: string;
  businessId: string;
  branchId: string;
  desiredDates: DateRange;
  proposedDates?: DateRange;
  status: "desired" | "accepted" | "declined" | "waitlisted" | "terms_proposed" | "terms_accepted" | "active";
  requestedAt: string;
  decidedAt?: string;
  decidedBy?: string;
  maxCapacity?: number;
  pinnedTemplateId?: string;
  pinnedTemplateVersion?: number;
}

export interface StudentIdentityCorrection {
  actorEmail: string;
  timestamp: string;
  reason: string;
  oldValues: {
    fullName?: string;
    matricNumber?: string;
    email?: string;
    department?: string;
    course?: string;
    session?: string;
  };
  newValues: {
    fullName?: string;
    matricNumber?: string;
    email?: string;
    department?: string;
    course?: string;
    session?: string;
  };
}

export interface StudentRosterRecord {
  id?: string; // stable record ID
  fullName?: string; // school-provided, mandatory
  email: string;
  matricNumber: string; // school-provided, mandatory
  department: string;
  course?: string;
  session: string;
  institutionId: string;
  status: "eligible" | "deactivated" | "claimed";
  deactivatedReason?: string;
  invitationStatus?: "unsent" | "sent" | "failed" | "claimed" | "revoked";
  invitationDeliveryError?: string;
  claimedByUserId?: string;
  claimedAt?: string;
  corrections?: StudentIdentityCorrection[];
  pinnedTemplateId?: string;
  pinnedTemplateVersion?: number;
}

export type InstitutionTemplate = TemplateDefinition;

export interface InstitutionEntitlement {
  institutionId: string;
  status: "active" | "inactive" | "expired";
  startedAt?: string;
  expiresAt?: string;
  provider: "OPay simulation" | "Team payment" | "opay" | string;
}

export interface TeamPaymentRecord {
  id: string;
  institutionId: string;
  amount: number; // NGN
  currency: "NGN";
  paymentMethod: "bank_transfer" | "direct_deposit" | "cheque" | "pos" | "other";
  receivedDate: string; // YYYY-MM-DD
  receiptReference: string;
  recordingAdminEmail: string;
  recordedAt: string; // ISO
  accessPeriodDays: number; // default 365
  startsAt: string; // ISO
  expiresAt: string; // ISO
  notes?: string;
}

export interface InstitutionalReviewRecord {
  id: string;
  institutionId: string;
  studentEmail: string;
  period: string; // e.g. "week-1" or "final"
  recordVersion: number;
  decision: "approved" | "needs_changes";
  remarks: string;
  reviewerEmail: string;
  reviewerName: string;
  reviewedAt: string;
}

export interface Invitation {
  id: string;
  organizationId: string;
  recipientEmail: string;
  recipientName?: string;
  inviterEmail: string;
  role: RolePreset;
  capabilities: Capability[];
  scope: GrantScope;
  token: string;
  expiresAt: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  allowedSubordinateRoles?: RolePreset[];
}

export interface AuditLogEntry {
  id: string;
  actorEmail: string;
  action: string;
  details: Record<string, unknown>;
  timestamp: string;
}

export interface InstitutionAnnouncement {
  id: string;
  institutionId: string;
  title: string;
  body: string;
  authorEmail: string;
  authorName?: string;
  targetDepartment?: string;
  publishedAt: string;
}

export interface InstitutionVisitRecord {
  id: string;
  institutionId: string;
  studentEmail: string;
  officerEmail: string;
  officerName: string;
  visitDate: string;
  establishmentName: string;
  branchAddress?: string;
  observations: string;
  recommendations?: string;
  signedAt: string;
}

export interface AccountContractState {
  organizations: Organization[];
  memberships: Membership[];
  invitations: Invitation[];
  businessUnits: BusinessUnit[];
  supervisorAssignments: SupervisorAssignment[];
  handoverTasks: HandoverTask[];
  attendanceClaims: AttendanceClaim[];
  dailyEntries: DailyEntry[];
  signOffs: SignOff[];
  placements: Placement[];
  rosterRecords: StudentRosterRecord[];
  templates: InstitutionTemplate[];
  entitlements: InstitutionEntitlement[];
  teamPayments: TeamPaymentRecord[];
  institutionalReviews?: InstitutionalReviewRecord[];
  announcements?: InstitutionAnnouncement[];
  visitingRecords?: InstitutionVisitRecord[];
  auditLogs: AuditLogEntry[];
}

export interface ContractResult<T = AccountContractState> {
  ok: boolean;
  state: T;
  error?: string;
  value?: unknown;
  message?: string;
}

export const STORAGE_KEY_CONTRACT = "siwes-platform-account-contract-v1";

export function computeContentHash(content: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < content.length; i++) {
    hash ^= content.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function nowIso(): string {
  return new Date().toISOString();
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function roleAssignmentConflict(
  state: AccountContractState,
  email: string,
  role: RolePreset,
  replacingMembershipId?: string,
): boolean {
  const normalized = normalizeEmail(email);
  if (normalized === "admin@siwit.test" && role !== "platform_admin") return true;
  return state.memberships.some((member) => member.active && member.id !== replacingMembershipId &&
    normalizeEmail(member.userEmail) === normalized && (member.roles.length !== 1 || member.roles[0] !== role));
}

export const ROLE_CONFLICT_MESSAGE = "Each account can have one role. Use an email that does not already have a different role.";

/**
 * Traverses business unit hierarchy to return all descendant IDs (including unitId).
 * Guarded with a visited Set to safely prevent cycles.
 */
export function resolveDescendants(unitId: string, units: BusinessUnit[]): string[] {
  const visited = new Set<string>();
  const queue = [unitId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (!visited.has(current)) {
      visited.add(current);
      for (const unit of units) {
        if (unit.parentId === current && !visited.has(unit.id)) {
          queue.push(unit.id);
        }
      }
    }
  }

  return Array.from(visited);
}

/**
 * Checks if actorEmail has the required capability within the requested scope.
 */
export function checkPermission(
  actorEmail: string,
  orgId: string,
  capability: Capability,
  targetScope: GrantScope,
  state: AccountContractState
): { allowed: boolean; reason?: string } {
  const normActor = normalizeEmail(actorEmail);

  // Platform admin bypass for system verification actions
  if (
    capability === "verify_organization" ||
    capability === "suspend_organization" ||
    capability === "restore_organization" ||
    capability === "audit_view"
  ) {
    if (normActor === "admin@siwit.test") {
      return { allowed: true };
    }
    const adminMem = state.memberships.find(
      (m) => normalizeEmail(m.userEmail) === normActor && m.roles.includes("platform_admin") && m.active
    );
    if (adminMem && !roleAssignmentConflict(state, normActor, "platform_admin")) return { allowed: true };
    return { allowed: false, reason: "Requires platform admin credentials" };
  }

  const org = state.organizations.find((o) => o.id === orgId);
  if (!org) {
    return { allowed: false, reason: "Organization not found" };
  }

  // Suspended or non-verified org cannot perform operational actions or activate grants
  if (org.verificationStatus === "suspended") {
    return {
      allowed: false,
      reason: "Organization is suspended: operational actions, new grants and trusted signing are blocked",
    };
  }

  if (org.verificationStatus !== "verified") {
    return {
      allowed: false,
      reason: `Organization verification status is ${org.verificationStatus}: operational actions blocked`,
    };
  }

  // Active membership check
  const membership = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normActor && m.organizationId === orgId && m.active
  );
  if (!membership) {
    return { allowed: false, reason: "Actor has no active membership in organization" };
  }
  const role = membership.roles[0];
  if (!role || roleAssignmentConflict(state, normActor, role)) {
    return { allowed: false, reason: ROLE_CONFLICT_MESSAGE };
  }
  if ((capability === "sign_logbook" || capability === "accept_and_supervise") && role !== "workplace_supervisor") {
    return { allowed: false, reason: "Requires a workplace supervisor account" };
  }

  // Check institution entitlement lapse for academic actions
  if (org.type === "institution") {
    const entitlement = state.entitlements.find((e) => e.institutionId === orgId);
    if (entitlement && (entitlement.status === "expired" || entitlement.status === "inactive")) {
      const isAcademicAction =
        capability === "academic_review" ||
        capability === "roster_management" ||
        capability === "visiting_officer" ||
        capability === "template_publish";
      if (isAcademicAction) {
        return {
          allowed: false,
          reason: "Institution entitlement has lapsed: academic records and review are blocked until renewal",
        };
      }
    }
  }

  // Check Owner defaults
  const isOwner = normalizeEmail(org.ownerEmail) === normActor &&
    role === (org.type === "business" ? "business_owner" : "institution_owner");
  if (isOwner) {
    if (org.type === "business") {
      // Business owner default capabilities
      const businessOwnerCaps: BusinessCapability[] = [
        "manage_units",
        "delegate_managers",
        "manage_staff",
        "grant_supervisor",
        "remove_supervisor",
        "intake",
        "assignment",
        "transfer_ownership",
      ];
      // Note: Business owner alone CANNOT sign logbook without a supervisor grant and assignment!
      if (businessOwnerCaps.includes(capability as BusinessCapability)) {
        return { allowed: true };
      }
    } else if (org.type === "institution") {
      const institutionOwnerCaps: InstitutionCapability[] = [
        "staff_access_management",
        "template_publish",
        "template_edit",
        "billing_management",
        "transfer_ownership",
        "roster_management",
        "announcement_publish",
        "academic_review",
      ];
      if (institutionOwnerCaps.includes(capability as InstitutionCapability)) {
        return { allowed: true };
      }
    }
  }

  // Check explicit grants
  const matchingGrants = membership.grants.filter((g) => g.capability === capability);
  if (matchingGrants.length === 0) {
    return { allowed: false, reason: `Actor lacks capability: ${capability}` };
  }

  for (const grant of matchingGrants) {
    // Supervision always requires a concrete site; a broad owner/staff grant is insufficient.
    if (capability === "accept_and_supervise" || capability === "sign_logbook") {
      const targetSite = targetScope.branchId || targetScope.unitId;
      if (!targetSite || ![grant.scope.branchId, grant.scope.unitId].includes(targetSite)) continue;
      if (grant.scope.businessId && grant.scope.businessId !== orgId) continue;
    }
    // Check unit scope match
    if (grant.scope.unitId) {
      const allowedUnitIds = grant.scope.includeDescendants
        ? resolveDescendants(grant.scope.unitId, org.units)
        : [grant.scope.unitId];

      const targetUnit = targetScope.unitId || targetScope.branchId;
      if (targetUnit && !allowedUnitIds.includes(targetUnit)) {
        continue;
      }
    }

    // Check department match for institution
    if (grant.scope.department && targetScope.department) {
      if (grant.scope.department.toLowerCase() !== targetScope.department.toLowerCase()) {
        continue;
      }
    }

    // Check session match
    if (grant.scope.session && targetScope.session) {
      if (grant.scope.session !== targetScope.session) {
        continue;
      }
    }

    return { allowed: true };
  }

  return { allowed: false, reason: "Target scope exceeds actor's permitted grant scope" };
}

export function hasBusinessCapability(
  state: AccountContractState,
  actorEmail: string,
  businessId: string,
  capability: BusinessCapability,
  siteId: string
): boolean {
  return checkPermission(actorEmail, businessId, capability, { unitId: siteId, branchId: siteId }, state).allowed;
}

/** Email-bound employer authorisation; the recipient still authenticates and accepts it. */
export function invitePilotSupervisor(
  actorEmail: string,
  businessId: string,
  input: { name: string; email: string; siteId: string },
  state: AccountContractState
): ContractResult {
  const name = input.name.trim();
  const email = normalizeEmail(input.email);
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return { ok: false, error: "Enter the supervisor's name and personal sign-in email.", state };
  if (roleAssignmentConflict(state, email, "workplace_supervisor")) return { ok: false, error: ROLE_CONFLICT_MESSAGE, state };
  const org = state.organizations.find((item) => item.id === businessId && item.type === "business");
  const permission = checkPermission(actorEmail, businessId, "grant_supervisor", { unitId: input.siteId, branchId: input.siteId }, state);
  if (!permission.allowed) return { ok: false, error: permission.reason, state };
  if (!org?.units.some((unit) => unit.id === input.siteId && unit.isTrainingSite && unit.address?.trim())) return { ok: false, error: "Choose an approved physical training site.", state };
  const createdAt = nowIso();
  const invitation: Invitation = {
    id: `inv-pilot-${crypto.randomUUID()}`,
    organizationId: businessId,
    recipientEmail: email,
    recipientName: name,
    inviterEmail: normalizeEmail(actorEmail),
    role: "workplace_supervisor",
    capabilities: ["sign_logbook", "accept_and_supervise"],
    scope: { businessId, unitId: input.siteId, branchId: input.siteId },
    token: `pilot-${crypto.randomUUID()}`,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    status: "pending",
  };
  return {
    ok: true,
    value: invitation,
    state: {
      ...state,
      invitations: [invitation, ...state.invitations.map((item) => item.organizationId === businessId && item.recipientEmail === email && item.status === "pending" && item.scope.unitId === input.siteId ? { ...item, status: "revoked" as const } : item)],
      auditLogs: [{ id: `audit-${crypto.randomUUID()}`, actorEmail, action: "INVITE_PILOT_SUPERVISOR", details: { businessId, siteId: input.siteId, recipientEmail: email }, timestamp: createdAt }, ...state.auditLogs],
    },
  };
}

export function revokeSupervisorInvitation(actorEmail: string, invitationId: string, state: AccountContractState): ContractResult {
  const invitation = state.invitations.find((item) => item.id === invitationId);
  if (!invitation || invitation.status !== "pending" || invitation.role !== "workplace_supervisor") return { ok: false, error: "Pending supervisor invitation not found.", state };
  const permission = checkPermission(actorEmail, invitation.organizationId, "remove_supervisor", invitation.scope, state);
  if (!permission.allowed) return { ok: false, error: permission.reason, state };
  return { ok: true, state: { ...state, invitations: state.invitations.map((item) => item.id === invitationId ? { ...item, status: "revoked" as const } : item), auditLogs: [{ id: `audit-${crypto.randomUUID()}`, actorEmail, action: "REVOKE_SUPERVISOR_INVITATION", details: { invitationId }, timestamp: nowIso() }, ...state.auditLogs] } };
}

/**
 * Evaluates whether actor can manage, grant, or revoke targetRole on targetEmail in targetScope.
 */
export function canManageRole(
  actorEmail: string,
  orgId: string,
  targetEmail: string,
  targetRole: RolePreset,
  targetScope: GrantScope,
  state: AccountContractState
): { allowed: boolean; reason?: string } {
  const normActor = normalizeEmail(actorEmail);
  const normTarget = normalizeEmail(targetEmail);

  // 1. Cannot manage self
  if (normActor === normTarget) {
    return { allowed: false, reason: "Managers cannot edit their own permissions" };
  }

  const org = state.organizations.find((o) => o.id === orgId);
  if (!org) return { allowed: false, reason: "Organization not found" };

  // 2. Cannot alter owner
  if (normalizeEmail(org.ownerEmail) === normTarget) {
    return { allowed: false, reason: "Cannot alter or remove organization owner" };
  }

  const actorMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normActor && m.organizationId === orgId && m.active
  );
  if (!actorMem) return { allowed: false, reason: "Actor is not an active member" };
  if (!actorMem.roles[0] || roleAssignmentConflict(state, normActor, actorMem.roles[0])) {
    return { allowed: false, reason: ROLE_CONFLICT_MESSAGE };
  }

  const isActorOwner = normalizeEmail(org.ownerEmail) === normActor;

  // Find actor's best tier (lowest number)
  const actorTier = ROLE_TIERS[actorMem.roles[0]];

  // Check target's existing membership if already member
  const targetMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normTarget && m.organizationId === orgId && m.active
  );

  if (targetMem) {
    const targetTier = Math.min(...targetMem.roles.map((r) => ROLE_TIERS[r] ?? 99));
    // Cannot manage peers or seniors!
    if (targetTier <= actorTier) {
      return { allowed: false, reason: "Cannot manage, edit or remove peer or senior manager" };
    }
  }

  // The role being granted or altered must be at a strictly lower seniority tier than actor
  const targetRoleTier = ROLE_TIERS[targetRole] ?? 99;
  if (targetRoleTier <= actorTier) {
    return { allowed: false, reason: `Actor tier (${actorTier}) cannot manage higher or equal tier role (${targetRoleTier})` };
  }

  // Institution specific rules
  if (org.type === "institution") {
    // Only owner can appoint or remove Staff Access Managers
    if (targetRole === "staff_access_manager" && !isActorOwner) {
      return { allowed: false, reason: "Only institution owner can appoint or remove Staff Access Managers" };
    }

    // Delegated Staff Access Manager can manage ordinary staff (tier 5) within department scope
    if (!isActorOwner) {
      const hasStaffMgmt = checkPermission(actorEmail, orgId, "staff_access_management", targetScope, state);
      if (!hasStaffMgmt.allowed) {
        return { allowed: false, reason: hasStaffMgmt.reason ?? "Lacks staff_access_management in scope" };
      }
    }
    return { allowed: true };
  }

  // Business specific rules
  if (org.type === "business") {
    // If appointing subordinate manager
    const isSubordinateManagerRole =
      targetRole === "district_access_manager" ||
      targetRole === "location_access_manager" ||
      targetRole === "branch_access_manager";

    if (isSubordinateManagerRole) {
      if (isActorOwner) return { allowed: true };

      // Senior manager must have explicit "delegate_managers" capability with allowedSubordinateRoles
      const delegateGrant = actorMem.grants.find(
        (g) => g.capability === "delegate_managers" && g.allowedSubordinateRoles?.includes(targetRole)
      );

      if (!delegateGrant) {
        return {
          allowed: false,
          reason: `Actor lacks explicit delegate_managers capability for role: ${targetRole}`,
        };
      }

      // Check unit scope: target unit must be within actor's descendant scope
      if (delegateGrant.scope.unitId && targetScope.unitId) {
        const descendants = resolveDescendants(delegateGrant.scope.unitId, org.units);
        if (!descendants.includes(targetScope.unitId)) {
          return { allowed: false, reason: "Target unit is outside grantor's authorized subtree" };
        }
      }
      return { allowed: true };
    }

    // If managing supervisor role
    if (targetRole === "workplace_supervisor") {
      const hasGrantPerm = checkPermission(actorEmail, orgId, "grant_supervisor", targetScope, state);
      const hasRemovePerm = checkPermission(actorEmail, orgId, "remove_supervisor", targetScope, state);
      if (!hasGrantPerm.allowed && !hasRemovePerm.allowed) {
        return { allowed: false, reason: "Lacks supervisor grant/removal permission for target unit" };
      }
      return { allowed: true };
    }

    // Ordinary business staff management
    const hasStaffMgmt = checkPermission(actorEmail, orgId, "manage_staff", targetScope, state);
    if (!hasStaffMgmt.allowed) {
      return { allowed: false, reason: hasStaffMgmt.reason ?? "Lacks manage_staff permission" };
    }
    return { allowed: true };
  }

  return { allowed: true };
}

/**
 * Denies self-review: student cannot review or sign their own logbook entry.
 */
export function denySelfReview(actorEmail: string, studentEmail: string): boolean {
  return normalizeEmail(actorEmail) === normalizeEmail(studentEmail);
}

/**
 * Evaluates institution entitlement rules.
 */
export function checkInstitutionEntitlementAccess(
  actorEmail: string,
  orgId: string,
  actionType: "academic_read" | "academic_review" | "export_records" | "billing_manage" | "account_recovery" | "staff_revoke",
  state: AccountContractState
): { allowed: boolean; reason?: string } {
  const org = state.organizations.find((o) => o.id === orgId);
  if (!org || org.type !== "institution") {
    return { allowed: false, reason: "Institution not found" };
  }

  const entitlement = state.entitlements.find((e) => e.institutionId === orgId);
  const now = Date.now();
  const isExpiredByDate = Boolean(entitlement?.expiresAt && new Date(entitlement.expiresAt).getTime() <= now);
  const isLapsed = !entitlement || entitlement.status === "expired" || entitlement.status === "inactive" || isExpiredByDate;

  if (isLapsed) {
    if (actionType === "billing_manage" || actionType === "account_recovery" || actionType === "staff_revoke") {
      return { allowed: true };
    }
    const normActor = normalizeEmail(actorEmail);
    const isStudent =
      state.memberships.some(
        (m) => normalizeEmail(m.userEmail) === normActor && m.roles.includes("student") && m.organizationId === orgId
      ) ||
      state.rosterRecords.some(
        (r) => normalizeEmail(r.email) === normActor && r.institutionId === orgId
      );
    if (isStudent && actionType === "export_records") {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason: "Institution entitlement has lapsed: academic records, reviews and exports are blocked until renewal",
    };
  }

  return { allowed: true };
}

// ============================================================================
// MUTATION OPERATIONS (Pure functions returning updated immutable state)
// ============================================================================

export function delegateSubordinateManager(
  actorEmail: string,
  orgId: string,
  targetEmail: string,
  targetRole: RolePreset,
  scope: GrantScope,
  state: AccountContractState
): ContractResult {
  const normTarget = normalizeEmail(targetEmail);
  const canManage = canManageRole(actorEmail, orgId, normTarget, targetRole, scope, state);
  if (!canManage.allowed) {
    return { ok: false, error: canManage.reason ?? "Permission denied", state };
  }
  if (roleAssignmentConflict(state, normTarget, targetRole)) return { ok: false, error: ROLE_CONFLICT_MESSAGE, state };

  const org = state.organizations.find((o) => o.id === orgId)!;
  let targetMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normTarget && m.organizationId === orgId
  );

  const grantsToAdd: Grant[] = [
    {
      id: `grant-${Date.now()}-staff`,
      capability: "manage_staff",
      scope: { ...scope, includeDescendants: targetRole !== "branch_access_manager" },
      grantedBy: actorEmail,
      grantedAt: nowIso(),
    },
    {
      id: `grant-${Date.now()}-grant-sup`,
      capability: "grant_supervisor",
      scope: { ...scope, includeDescendants: targetRole !== "branch_access_manager" },
      grantedBy: actorEmail,
      grantedAt: nowIso(),
    },
    {
      id: `grant-${Date.now()}-rem-sup`,
      capability: "remove_supervisor",
      scope: { ...scope, includeDescendants: targetRole !== "branch_access_manager" },
      grantedBy: actorEmail,
      grantedAt: nowIso(),
    },
  ];

  let updatedMemberships: Membership[];
  if (targetMem) {
    const updatedGrants = [...(targetMem.active ? targetMem.grants : []), ...grantsToAdd];
    updatedMemberships = state.memberships.map((m) =>
      m.id === targetMem!.id
        ? { ...m, roles: [targetRole], grants: updatedGrants, active: true, unitId: scope.unitId ?? m.unitId }
        : m
    );
  } else {
    const newMem: Membership = {
      id: `mem-${Date.now()}-${normTarget}`,
      userEmail: normTarget,
      organizationId: orgId,
      organizationType: org.type,
      roles: [targetRole],
      grants: grantsToAdd,
      active: true,
      joinedAt: nowIso(),
      unitId: scope.unitId,
    };
    updatedMemberships = [...state.memberships, newMem];
  }

  const auditEntry: AuditLogEntry = {
    id: `audit-${Date.now()}`,
    actorEmail,
    action: "DELEGATE_SUBORDINATE_MANAGER",
    details: { orgId, targetEmail: normTarget, targetRole, scope },
    timestamp: nowIso(),
  };

  return {
    ok: true,
    state: {
      ...state,
      memberships: updatedMemberships,
      auditLogs: [auditEntry, ...state.auditLogs],
    },
  };
}

export function grantSupervisorRole(
  actorEmail: string,
  orgId: string,
  targetEmail: string,
  branchId: string,
  state: AccountContractState
): ContractResult {
  const normTarget = normalizeEmail(targetEmail);
  const permCheck = checkPermission(actorEmail, orgId, "grant_supervisor", { unitId: branchId, branchId }, state);
  if (!permCheck.allowed) {
    return { ok: false, error: permCheck.reason ?? "Permission denied", state };
  }
  if (roleAssignmentConflict(state, normTarget, "workplace_supervisor")) return { ok: false, error: ROLE_CONFLICT_MESSAGE, state };

  const org = state.organizations.find((o) => o.id === orgId)!;
  const branchUnit = org.units.find((u) => u.id === branchId);
  if (!branchUnit) {
    return { ok: false, error: `Branch ${branchId} does not exist in business`, state };
  }

  const newGrant: Grant = {
    id: `grant-sup-${Date.now()}`,
    capability: "sign_logbook",
    scope: { branchId, unitId: branchId, businessId: orgId },
    grantedBy: actorEmail,
    grantedAt: nowIso(),
  };

  let targetMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normTarget && m.organizationId === orgId
  );

  let updatedMemberships: Membership[];
  if (targetMem) {
    updatedMemberships = state.memberships.map((m) =>
      m.id === targetMem!.id ? { ...m, roles: ["workplace_supervisor"], grants: [...(m.active ? m.grants : []), newGrant], active: true } : m
    );
  } else {
    const newMem: Membership = {
      id: `mem-${Date.now()}-${normTarget}`,
      userEmail: normTarget,
      organizationId: orgId,
      organizationType: "business",
      roles: ["workplace_supervisor"],
      grants: [newGrant],
      active: true,
      joinedAt: nowIso(),
      unitId: branchId,
    };
    updatedMemberships = [...state.memberships, newMem];
  }

  return {
    ok: true,
    state: {
      ...state,
      memberships: updatedMemberships,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "GRANT_SUPERVISOR_ROLE",
          details: { orgId, targetEmail: normTarget, branchId },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function removeSupervisorRole(
  actorEmail: string,
  orgId: string,
  targetEmail: string,
  branchId: string,
  reason: string,
  state: AccountContractState
): ContractResult {
  const normTarget = normalizeEmail(targetEmail);
  const permCheck = checkPermission(actorEmail, orgId, "remove_supervisor", { unitId: branchId, branchId }, state);
  if (!permCheck.allowed) {
    return { ok: false, error: permCheck.reason ?? "Permission denied", state };
  }

  const targetMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normTarget && m.organizationId === orgId && m.active && m.roles[0] === "workplace_supervisor"
  );
  if (!targetMem) {
    return { ok: false, error: "Target is not an active member of organization", state };
  }

  // Remove workplace_supervisor grants for this branch, keeping other grants/roles
  const remainingGrants = targetMem.grants.filter(
    (g) => !(["sign_logbook", "accept_and_supervise"].includes(g.capability) && (g.scope.branchId === branchId || g.scope.unitId === branchId))
  );

  const stillHasSupervisorGrants = remainingGrants.some((g) => g.capability === "sign_logbook");
  const updatedMemberships = state.memberships.map((m) =>
    m.id === targetMem.id ? { ...m, active: stillHasSupervisorGrants, grants: remainingGrants } : m
  );

  // Close active supervisor assignments for this supervisor in this branch
  const closedAssignments: SupervisorAssignment[] = [];
  const updatedAssignments = state.supervisorAssignments.map((a) => {
    if (
      normalizeEmail(a.supervisorEmail) === normTarget &&
      a.branchId === branchId &&
      (a.status === "accepted" || a.status === "pending")
    ) {
      const closed: SupervisorAssignment = {
        ...a,
        status: "closed",
        closedAt: nowIso(),
        closedReason: reason,
      };
      closedAssignments.push(closed);
      return closed;
    }
    return a;
  });

  // Generate handover tasks for pending unreviewed entries
  const newHandovers: HandoverTask[] = [];
  for (const assignment of closedAssignments) {
    const unreviewed = state.dailyEntries.filter(
      (e) =>
        normalizeEmail(e.studentEmail) === normalizeEmail(assignment.studentEmail) &&
        (e.status === "submitted" || e.status === "needs_changes")
    );

    for (const entry of unreviewed) {
      newHandovers.push({
        id: `handover-${Date.now()}-${entry.id}`,
        businessId: orgId,
        branchId,
        studentEmail: entry.studentEmail,
        previousSupervisorEmail: normTarget,
        entryDate: entry.date,
        reason,
        status: "pending",
        createdAt: nowIso(),
      });
    }
  }

  return {
    ok: true,
    state: {
      ...state,
      memberships: updatedMemberships,
      supervisorAssignments: updatedAssignments,
      handoverTasks: [...newHandovers, ...state.handoverTasks],
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "REMOVE_SUPERVISOR_ROLE",
          details: { orgId, targetEmail: normTarget, branchId, reason, handoversCreated: newHandovers.length },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function removeFromUnit(
  actorEmail: string,
  orgId: string,
  targetEmail: string,
  unitId: string,
  reason: string,
  state: AccountContractState
): ContractResult {
  const normTarget = normalizeEmail(targetEmail);
  const canManage = canManageRole(actorEmail, orgId, normTarget, "operations_staff", { unitId }, state);
  if (!canManage.allowed) {
    return { ok: false, error: canManage.reason ?? "Permission denied", state };
  }

  const targetMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normTarget && m.organizationId === orgId && m.active
  );
  if (!targetMem) return { ok: false, error: "Target membership not found", state };

  const org = state.organizations.find((o) => o.id === orgId)!;
  const affectedUnitIds = resolveDescendants(unitId, org.units);

  // Filter out grants covering the affected units
  const remainingGrants = targetMem.grants.filter((g) => {
    const gUnit = g.scope.unitId || g.scope.branchId;
    return !gUnit || !affectedUnitIds.includes(gUnit);
  });

  const updatedMemberships = state.memberships.map((m) =>
    m.id === targetMem.id
      ? { ...m, grants: remainingGrants, unitId: affectedUnitIds.includes(m.unitId ?? "") ? undefined : m.unitId }
      : m
  );

  return {
    ok: true,
    state: {
      ...state,
      memberships: updatedMemberships,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "REMOVE_FROM_UNIT",
          details: { orgId, targetEmail: normTarget, unitId, reason },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function removeFromOrganization(
  actorEmail: string,
  orgId: string,
  targetEmail: string,
  reason: string,
  state: AccountContractState
): ContractResult {
  const normTarget = normalizeEmail(targetEmail);
  const org = state.organizations.find((o) => o.id === orgId);
  if (!org) return { ok: false, error: "Organization not found", state };

  // Last owner protection
  if (normalizeEmail(org.ownerEmail) === normTarget) {
    return { ok: false, error: "Cannot remove organization owner: transfer ownership first", state };
  }

  const canManage = canManageRole(actorEmail, orgId, normTarget, "operations_staff", {}, state);
  if (!canManage.allowed) {
    return { ok: false, error: canManage.reason ?? "Permission denied", state };
  }

  const targetMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normTarget && m.organizationId === orgId && m.active
  );
  if (!targetMem) return { ok: false, error: "Target membership not found", state };

  // Revoke membership
  const updatedMemberships = state.memberships.map((m) =>
    m.id === targetMem.id ? { ...m, active: false } : m
  );

  // Close any supervisor assignments
  const updatedAssignments = state.supervisorAssignments.map((a) =>
    normalizeEmail(a.supervisorEmail) === normTarget && a.businessId === orgId && a.status === "accepted"
      ? { ...a, status: "closed" as const, closedAt: nowIso(), closedReason: reason }
      : a
  );

  return {
    ok: true,
    state: {
      ...state,
      memberships: updatedMemberships,
      supervisorAssignments: updatedAssignments,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "REMOVE_FROM_ORGANIZATION",
          details: { orgId, targetEmail: normTarget, reason },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function transferOwnership(
  actorEmail: string,
  orgId: string,
  newOwnerEmail: string,
  retainPreviousAsStaff: boolean,
  state: AccountContractState
): ContractResult {
  const normActor = normalizeEmail(actorEmail);
  const normNewOwner = normalizeEmail(newOwnerEmail);

  const org = state.organizations.find((o) => o.id === orgId);
  if (!org) return { ok: false, error: "Organization not found", state };

  if (normalizeEmail(org.ownerEmail) !== normActor) {
    return { ok: false, error: "Only current owner can transfer ownership", state };
  }

  if (normActor === normNewOwner) {
    return { ok: false, error: "Cannot transfer ownership to yourself", state };
  }

  const ownerRole: RolePreset = org.type === "business" ? "business_owner" : "institution_owner";
  const newOwnerMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normNewOwner && m.organizationId === orgId
  );
  const previousOwnerMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normActor && m.organizationId === orgId && m.active
  );
  if (!previousOwnerMem || roleAssignmentConflict(state, normActor, ownerRole)) {
    return { ok: false, error: "Requires an active organization owner account.", state };
  }
  const staffRole: RolePreset = org.type === "business" ? "operations_staff" : "reviewer";
  if (roleAssignmentConflict(state, normNewOwner, ownerRole) ||
      (retainPreviousAsStaff && roleAssignmentConflict(state, normActor, staffRole, previousOwnerMem.id))) {
    return { ok: false, error: ROLE_CONFLICT_MESSAGE, state };
  }

  // Atomically update org owner
  const updatedOrgs = state.organizations.map((o) =>
    o.id === orgId ? { ...o, ownerEmail: normNewOwner } : o
  );

  // Ensure new owner has membership
  let updatedMemberships: Membership[];
  if (newOwnerMem) {
    updatedMemberships = state.memberships.map((m) =>
      m.id === newOwnerMem!.id
        ? { ...m, roles: [ownerRole], grants: [], active: true }
        : m
    );
  } else {
    const createdMem: Membership = {
      id: `mem-${Date.now()}-${normNewOwner}`,
      userEmail: normNewOwner,
      organizationId: orgId,
      organizationType: org.type,
      roles: [ownerRole],
      grants: [],
      active: true,
      joinedAt: nowIso(),
    };
    updatedMemberships = [...state.memberships, createdMem];
  }

  // Update previous owner's membership
  updatedMemberships = updatedMemberships.map((m) => {
    if (normalizeEmail(m.userEmail) === normActor && m.organizationId === orgId) {
      if (retainPreviousAsStaff) {
        return {
          ...m,
          roles: [staffRole],
          grants: [],
          active: true,
        };
      }
      return { ...m, active: false };
    }
    return m;
  });

  return {
    ok: true,
    state: {
      ...state,
      organizations: updatedOrgs,
      memberships: updatedMemberships,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "TRANSFER_OWNERSHIP",
          details: { orgId, newOwnerEmail: normNewOwner, retainPreviousAsStaff },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function moveBusinessUnit(
  actorEmail: string,
  orgId: string,
  unitId: string,
  newParentId: string | null,
  state: AccountContractState
): ContractResult {
  const permCheck = checkPermission(actorEmail, orgId, "manage_units", {}, state);
  if (!permCheck.allowed) {
    return { ok: false, error: permCheck.reason ?? "Permission denied to manage unit structure", state };
  }

  const org = state.organizations.find((o) => o.id === orgId);
  if (!org || org.type !== "business") {
    return { ok: false, error: "Business not found", state };
  }

  const unit = org.units.find((u) => u.id === unitId);
  if (!unit) return { ok: false, error: `Unit ${unitId} not found in business`, state };

  // Detect cycle
  if (newParentId === unitId) {
    return { ok: false, error: "Cycle detected: cannot set a unit as its own parent", state };
  }

  if (newParentId !== null) {
    const parentUnit = org.units.find((u) => u.id === newParentId);
    if (!parentUnit) {
      return { ok: false, error: "Foreign parent rejected: new parent does not belong to this business", state };
    }

    const descendants = resolveDescendants(unitId, org.units);
    if (descendants.includes(newParentId)) {
      return { ok: false, error: "Cycle detected: cannot reparent a unit under one of its own descendants", state };
    }
  }

  // Update parent relationship preserving stable ID and training site history
  const updatedUnits = org.units.map((u) =>
    u.id === unitId ? { ...u, parentId: newParentId } : u
  );

  const updatedOrgs = state.organizations.map((o) =>
    o.id === orgId ? { ...o, units: updatedUnits } : o
  );

  return {
    ok: true,
    state: {
      ...state,
      organizations: updatedOrgs,
      businessUnits: state.businessUnits.map((u) => (u.id === unitId ? { ...u, parentId: newParentId } : u)),
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "MOVE_BUSINESS_UNIT",
          details: { orgId, unitId, previousParentId: unit.parentId, newParentId },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function verifyOrganization(
  adminEmail: string,
  orgId: string,
  decision: VerificationState,
  reason: string,
  evidence: string,
  state: AccountContractState
): ContractResult {
  const normAdmin = normalizeEmail(adminEmail);
  const org = state.organizations.find((o) => o.id === orgId);
  if (!org) return { ok: false, error: "Organization not found", state };

  // Owners cannot self-verify
  if (normalizeEmail(org.ownerEmail) === normAdmin) {
    return { ok: false, error: "Owners cannot self-verify their own organization", state };
  }

  const permCheck = checkPermission(adminEmail, orgId, "verify_organization", {}, state);
  if (!permCheck.allowed) {
    return { ok: false, error: permCheck.reason ?? "Only platform admin can verify organizations", state };
  }

  const record: VerificationRecord = {
    adminEmail: normAdmin,
    decision,
    reason,
    evidence,
    timestamp: nowIso(),
  };

  const updatedOrgs = state.organizations.map((o) =>
    o.id === orgId
      ? {
          ...o,
          verificationStatus: decision,
          verificationHistory: [record, ...o.verificationHistory],
        }
      : o
  );

  const updatedState: AccountContractState = {
    ...state,
    organizations: updatedOrgs,
    auditLogs: [
      {
        id: `audit-${Date.now()}`,
        actorEmail: adminEmail,
        action: "VERIFY_ORGANIZATION",
        details: { orgId, decision, reason, evidence },
        timestamp: nowIso(),
      },
      ...state.auditLogs,
    ],
  };
  return {
    ok: true,
    state: updatedState,
  };
}

export function suspendOrganization(
  adminEmail: string,
  orgId: string,
  reason: string,
  state: AccountContractState
): ContractResult {
  return verifyOrganization(adminEmail, orgId, "suspended", reason, "Platform admin suspension enforcement", state);
}

export function restoreOrganization(
  adminEmail: string,
  orgId: string,
  reason: string,
  state: AccountContractState
): ContractResult {
  return verifyOrganization(adminEmail, orgId, "verified", reason, "Platform admin restoration audit", state);
}

export function toggleOrganizationPublication(
  actorEmail: string,
  orgId: string,
  state: AccountContractState
): ContractResult {
  const normActor = normalizeEmail(actorEmail);
  const org = state.organizations.find((o) => o.id === orgId);
  if (!org) return { ok: false, error: "Organization not found", state };

  const isOwner = normalizeEmail(org.ownerEmail) === normActor;
  const isAdmin = normActor === "admin@siwit.test";
  if (!isOwner && !isAdmin) {
    return { ok: false, error: "Only organization owner or platform admin can toggle publication", state };
  }

  // Publication boundary rule: Only verified organizations can publish approved branches
  if (org.verificationStatus !== "verified") {
    return {
      ok: false,
      error: `Cannot publish branches: organization status is ${org.verificationStatus}. Only verified organizations may publish on the map directory.`,
      state,
    };
  }

  const nextPublished = !org.published;
  const updatedOrgs = state.organizations.map((o) =>
    o.id === orgId ? { ...o, published: nextPublished } : o
  );

  return {
    ok: true,
    state: {
      ...state,
      organizations: updatedOrgs,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: nextPublished ? "PUBLISH_ORGANIZATION" : "UNPUBLISH_ORGANIZATION",
          details: { orgId, published: nextPublished },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function reissueInvitation(
  adminEmail: string,
  invitationId: string,
  state: AccountContractState
): ContractResult {
  const normAdmin = normalizeEmail(adminEmail);
  if (normAdmin !== "admin@siwit.test") {
    return { ok: false, error: "Only platform administrators can reissue invitations", state };
  }

  const inv = state.invitations.find((i) => i.id === invitationId);
  if (!inv) return { ok: false, error: "Invitation not found", state };

  const newToken = `tok-reissue-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const updatedInvitations = state.invitations.map((i) =>
    i.id === invitationId
      ? {
          ...i,
          token: newToken,
          expiresAt,
          status: "pending" as const,
        }
      : i
  );

  return {
    ok: true,
    value: newToken,
    state: {
      ...state,
      invitations: updatedInvitations,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: adminEmail,
          action: "REISSUE_INVITATION",
          details: { invitationId, recipientEmail: inv.recipientEmail, organizationId: inv.organizationId, expiresAt, newToken },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function recordSupportAccess(
  adminEmail: string,
  targetScope: string,
  reason: string,
  state: AccountContractState
): ContractResult {
  const normAdmin = normalizeEmail(adminEmail);
  if (normAdmin !== "admin@siwit.test") {
    return { ok: false, error: "Only platform administrators can record support access", state };
  }

  if (!reason || reason.trim().length < 8) {
    return { ok: false, error: "A mandatory, detailed justification is required for exceptional support access", state };
  }

  const entry: AuditLogEntry = {
    id: `audit-${Date.now()}`,
    actorEmail: adminEmail,
    action: "EXCEPTIONAL_SUPPORT_ACCESS",
    details: {
      targetScope: targetScope.trim(),
      reason: reason.trim(),
      boundaryNotice: "No unrestricted routine browsing of all student logbooks or silently signing/grading on behalf of others.",
    },
    timestamp: nowIso(),
  };

  return {
    ok: true,
    state: {
      ...state,
      auditLogs: [entry, ...state.auditLogs],
    },
  };
}

export function flagDuplicateOrganization(
  adminEmail: string,
  orgId: string,
  flagged: boolean,
  notes: string,
  state: AccountContractState
): ContractResult {
  const org = state.organizations.find((o) => o.id === orgId);
  if (!org) return { ok: false, error: "Organization not found", state };

  const updatedMetadata: EntityInspectionMetadata = {
    ...(org.metadata ?? {}),
    flaggedDuplicate: flagged,
    duplicateNotes: notes,
  };

  const updatedOrgs = state.organizations.map((o) =>
    o.id === orgId ? { ...o, metadata: updatedMetadata } : o
  );

  return {
    ok: true,
    state: {
      ...state,
      organizations: updatedOrgs,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: adminEmail,
          action: flagged ? "FLAG_DUPLICATE_ORGANIZATION" : "UNFLAG_DUPLICATE_ORGANIZATION",
          details: { orgId, notes },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function requestPlacement(
  studentEmail: string,
  businessId: string,
  branchId: string,
  dates: DateRange,
  state: AccountContractState
): ContractResult {
  const normStudent = normalizeEmail(studentEmail);
  const business = state.organizations.find((o) => o.id === businessId);
  if (!business || business.type !== "business") {
    return { ok: false, error: "Business not found", state };
  }

  if (business.verificationStatus !== "verified") {
    return { ok: false, error: `Business is ${business.verificationStatus}: cannot request placement`, state };
  }

  const branch = business.units.find((u) => u.id === branchId);
  if (!branch || !branch.isTrainingSite) {
    return { ok: false, error: "Target unit is not an approved training branch", state };
  }

  const rosterRecord = state.rosterRecords.find(
    (r) => normalizeEmail(r.email) === normStudent && r.status !== "deactivated"
  );
  if (!rosterRecord) {
    return { ok: false, error: "Student is not in active roster or is deactivated", state };
  }

  const org = state.organizations.find((o) => o.id === rosterRecord.institutionId);
  const pinnedTemplateId = rosterRecord.pinnedTemplateId || org?.assignedTemplateId || "tmpl-siwit-standard-v1";
  const tmpl = state.templates.find((t) => t.id === pinnedTemplateId);
  const pinnedTemplateVersion = rosterRecord.pinnedTemplateVersion || tmpl?.version || 1;

  const placement: Placement = {
    id: `place-${Date.now()}-${normStudent}`,
    studentEmail: normStudent,
    businessId,
    branchId,
    desiredDates: dates,
    status: "desired",
    requestedAt: nowIso(),
    maxCapacity: business.capacityLimit ?? 10,
    pinnedTemplateId,
    pinnedTemplateVersion,
  };

  return {
    ok: true,
    state: {
      ...state,
      placements: [placement, ...state.placements],
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: studentEmail,
          action: "REQUEST_PLACEMENT",
          details: { businessId, branchId, dates },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function respondToPlacement(
  actorEmail: string,
  orgId: string,
  placementId: string,
  decision: "accepted" | "declined" | "waitlisted" | "terms_proposed",
  proposedDates: DateRange | undefined,
  state: AccountContractState
): ContractResult {
  const placement = state.placements.find((p) => p.id === placementId);
  if (!placement) return { ok: false, error: "Placement request not found", state };

  // Actor must have explicit intake capability for the target branch
  const intakeCheck = checkPermission(actorEmail, orgId, "intake", { unitId: placement.branchId }, state);
  if (!intakeCheck.allowed) {
    return { ok: false, error: intakeCheck.reason ?? "Actor lacks intake capability for this branch", state };
  }

  // Capacity check on acceptance
  if (decision === "accepted") {
    const currentActivePlacements = state.placements.filter(
      (p) =>
        p.businessId === orgId &&
        p.branchId === placement.branchId &&
        (p.status === "accepted" || p.status === "active")
    ).length;

    const limit = placement.maxCapacity ?? 10;
    if (currentActivePlacements >= limit) {
      return { ok: false, error: `Branch capacity limit (${limit}) reached. Cannot accept additional students.`, state };
    }
  }

  const updatedPlacements = state.placements.map((p) =>
    p.id === placementId
      ? {
          ...p,
          status: decision,
          proposedDates: proposedDates ?? p.proposedDates,
          decidedAt: nowIso(),
          decidedBy: actorEmail,
        }
      : p
  );

  return {
    ok: true,
    state: {
      ...state,
      placements: updatedPlacements,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "RESPOND_TO_PLACEMENT",
          details: { placementId, decision, proposedDates },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function assignSupervisor(
  actorEmail: string,
  orgId: string,
  studentEmail: string,
  supervisorEmail: string,
  branchId: string,
  period: DateRange,
  state: AccountContractState
): ContractResult {
  const normSupervisor = normalizeEmail(supervisorEmail);
  const normStudent = normalizeEmail(studentEmail);

  // Actor must have assignment capability
  const permCheck = checkPermission(actorEmail, orgId, "assignment", { unitId: branchId }, state);
  if (!permCheck.allowed) {
    return { ok: false, error: permCheck.reason ?? "Actor lacks assignment capability", state };
  }

  // Supervisor must have active supervisor grant covering branchId
  const supMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normSupervisor && m.organizationId === orgId && m.active
  );
  if (!supMem || !supMem.roles.includes("workplace_supervisor")) {
    return { ok: false, error: "Target supervisor does not have active workplace_supervisor role", state };
  }

  const hasSignGrant = supMem.grants.some(
    (g) => g.capability === "sign_logbook" && (g.scope.branchId === branchId || g.scope.unitId === branchId)
  );
  if (!hasSignGrant) {
    return { ok: false, error: "Supervisor does not have signing grant for this branch", state };
  }

  const assignment: SupervisorAssignment = {
    id: `assign-${Date.now()}-${normStudent}`,
    supervisorEmail: normSupervisor,
    studentEmail: normStudent,
    businessId: orgId,
    branchId,
    periodStart: period.start,
    periodEnd: period.end,
    status: "pending",
    assignedBy: actorEmail,
    assignedAt: nowIso(),
  };

  return {
    ok: true,
    state: {
      ...state,
      supervisorAssignments: [assignment, ...state.supervisorAssignments],
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "ASSIGN_SUPERVISOR",
          details: { studentEmail: normStudent, supervisorEmail: normSupervisor, branchId, period },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function confirmSupervisorAssignment(
  supervisorEmail: string,
  assignmentId: string,
  state: AccountContractState
): ContractResult {
  const normSup = normalizeEmail(supervisorEmail);
  const assignment = state.supervisorAssignments.find((a) => a.id === assignmentId);
  if (!assignment) return { ok: false, error: "Assignment not found", state };

  if (normalizeEmail(assignment.supervisorEmail) !== normSup) {
    return { ok: false, error: "Only the assigned supervisor can confirm this assignment", state };
  }

  if (assignment.status !== "pending") {
    return { ok: false, error: `Assignment is already ${assignment.status}`, state };
  }

  const updatedAssignments = state.supervisorAssignments.map((a) =>
    a.id === assignmentId ? { ...a, status: "accepted" as const, acceptedAt: nowIso() } : a
  );

  // Activate placement
  const updatedPlacements = state.placements.map((p) =>
    normalizeEmail(p.studentEmail) === normalizeEmail(assignment.studentEmail) && p.branchId === assignment.branchId
      ? { ...p, status: "active" as const }
      : p
  );

  return {
    ok: true,
    state: {
      ...state,
      supervisorAssignments: updatedAssignments,
      placements: updatedPlacements,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: supervisorEmail,
          action: "CONFIRM_SUPERVISOR_ASSIGNMENT",
          details: { assignmentId },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function submitDailyEntry(
  studentEmail: string,
  date: string,
  summary: string,
  skills: string,
  state: AccountContractState
): ContractResult {
  const normStudent = normalizeEmail(studentEmail);

  if (summary.trim().length > DAILY_ENTRY_MAX_CHARS) {
    return { ok: false, error: `Daily entry summary cannot exceed ${DAILY_ENTRY_MAX_CHARS} characters`, state };
  }

  // Active placement check
  const activePlacement = state.placements.find(
    (p) => normalizeEmail(p.studentEmail) === normStudent && p.status === "active"
  );
  if (!activePlacement) {
    return { ok: false, error: "Student must have an active placement to submit logbook entries", state };
  }

  const existingEntry = state.dailyEntries.find(
    (e) => normalizeEmail(e.studentEmail) === normStudent && e.date === date
  );

  let updatedEntries: DailyEntry[];
  if (existingEntry) {
    updatedEntries = state.dailyEntries.map((e) =>
      e.id === existingEntry.id
        ? {
            ...e,
            summary: summary.trim(),
            skills: skills.trim(),
            status: "submitted",
          }
        : e
    );
  } else {
    const newEntry: DailyEntry = {
      id: `entry-${Date.now()}-${date}`,
      studentEmail: normStudent,
      date,
      summary: summary.trim(),
      skills: skills.trim(),
      status: "submitted",
      version: 1,
      revisions: [],
    };
    updatedEntries = [newEntry, ...state.dailyEntries];
  }

  return {
    ok: true,
    state: {
      ...state,
      dailyEntries: updatedEntries,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: studentEmail,
          action: "SUBMIT_DAILY_ENTRY",
          details: { date, summaryLength: summary.length },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function confirmAttendance(
  supervisorEmail: string,
  studentEmail: string,
  date: string,
  status: "confirmed" | "disputed",
  note: string | undefined,
  state: AccountContractState
): ContractResult {
  const normSup = normalizeEmail(supervisorEmail);
  const normStudent = normalizeEmail(studentEmail);

  // Self review guard
  if (denySelfReview(normSup, normStudent)) {
    return { ok: false, error: "Students cannot confirm their own attendance claims", state };
  }

  // Check supervisor assignment covering this date
  const assignment = state.supervisorAssignments.find(
    (a) =>
      normalizeEmail(a.supervisorEmail) === normSup &&
      normalizeEmail(a.studentEmail) === normStudent &&
      a.status === "accepted" &&
      a.periodStart <= date &&
      a.periodEnd >= date
  );

  if (!assignment) {
    return { ok: false, error: "No accepted supervisor assignment found covering this date", state };
  }

  const existing = state.attendanceClaims.find(
    (c) => normalizeEmail(c.studentEmail) === normStudent && c.date === date
  );

  let updatedClaims: AttendanceClaim[];
  if (existing) {
    updatedClaims = state.attendanceClaims.map((c) =>
      c.id === existing.id
        ? {
            ...c,
            status,
            note: note?.trim(),
            confirmedBy: normSup,
            confirmedAt: nowIso(),
          }
        : c
    );
  } else {
    const newClaim: AttendanceClaim = {
      id: `att-${Date.now()}-${date}`,
      studentEmail: normStudent,
      businessId: assignment.businessId,
      branchId: assignment.branchId,
      date,
      status,
      note: note?.trim(),
      confirmedBy: normSup,
      confirmedAt: nowIso(),
    };
    updatedClaims = [newClaim, ...state.attendanceClaims];
  }

  return {
    ok: true,
    state: {
      ...state,
      attendanceClaims: updatedClaims,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: supervisorEmail,
          action: "CONFIRM_ATTENDANCE",
          details: { studentEmail: normStudent, date, status, note },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function reviewDailyEntry(
  supervisorEmail: string,
  studentEmail: string,
  date: string,
  status: "approved" | "needs_changes",
  feedback: string | undefined,
  state: AccountContractState
): ContractResult {
  const normSup = normalizeEmail(supervisorEmail);
  const normStudent = normalizeEmail(studentEmail);

  if (denySelfReview(normSup, normStudent)) {
    return { ok: false, error: "Students cannot review or approve their own entries", state };
  }

  const assignment = state.supervisorAssignments.find(
    (a) =>
      normalizeEmail(a.supervisorEmail) === normSup &&
      normalizeEmail(a.studentEmail) === normStudent &&
      a.status === "accepted" &&
      a.periodStart <= date &&
      a.periodEnd >= date
  );

  if (!assignment) {
    return { ok: false, error: "Supervisor has no accepted assignment covering this entry date", state };
  }

  const entry = state.dailyEntries.find(
    (e) => normalizeEmail(e.studentEmail) === normStudent && e.date === date
  );
  if (!entry) return { ok: false, error: "Daily entry not found", state };

  const updatedEntries = state.dailyEntries.map((e) =>
    e.id === entry.id
      ? {
          ...e,
          status,
          feedback: feedback?.trim(),
          reviewedBy: normSup,
          reviewedAt: nowIso(),
        }
      : e
  );

  return {
    ok: true,
    state: {
      ...state,
      dailyEntries: updatedEntries,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: supervisorEmail,
          action: "REVIEW_DAILY_ENTRY",
          details: { studentEmail: normStudent, date, status, feedback },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function signWeeklyLogbook(
  supervisorEmail: string,
  studentEmail: string,
  weekStart: string,
  remark: string,
  state: AccountContractState
): ContractResult {
  const normSup = normalizeEmail(supervisorEmail);
  const normStudent = normalizeEmail(studentEmail);

  if (denySelfReview(normSup, normStudent)) {
    return { ok: false, error: "Cannot sign own student logbook", state };
  }

  const assignment = state.supervisorAssignments.find(
    (a) =>
      normalizeEmail(a.supervisorEmail) === normSup &&
      normalizeEmail(a.studentEmail) === normStudent &&
      a.periodStart <= weekStart &&
      a.periodEnd >= weekStart
  );

  if (!assignment) {
    return { ok: false, error: "No accepted supervisor assignment covering this week", state };
  }

  if (assignment.status === "closed") {
    return { ok: false, error: "Revocation blocks signing: supervisor assignment was closed", state };
  }

  if (assignment.status !== "accepted") {
    return { ok: false, error: "No accepted supervisor assignment covering this week", state };
  }

  // Revocation race check: supervisor's active membership & signing grant MUST be valid at final commit
  const supMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normSup && m.organizationId === assignment.businessId && m.active
  );
  if (!supMem) {
    return { ok: false, error: "Revocation blocks signing: supervisor membership is inactive", state };
  }

  const hasSignGrant = supMem.grants.some(
    (g) => g.capability === "sign_logbook" && (g.scope.branchId === assignment.branchId || g.scope.unitId === assignment.branchId)
  );
  if (!hasSignGrant) {
    return { ok: false, error: "Revocation blocks signing: signing grant has been revoked", state };
  }

  const org = state.organizations.find((o) => o.id === assignment.businessId);
  if (!org || org.verificationStatus !== "verified") {
    return { ok: false, error: "Business is not verified: trusted signing blocked", state };
  }

  const entriesToSign = state.dailyEntries.filter((e) => normalizeEmail(e.studentEmail) === normStudent);
  const contentToHash = entriesToSign.map((e) => `${e.date}:${e.summary}:${e.skills}`).join("|") + `|${remark}`;
  const contentHash = computeContentHash(contentToHash);

  const signOff: SignOff = {
    id: `sign-${Date.now()}-${normStudent}`,
    signerEmail: normSup,
    signerName: supMem.userName ?? "Workplace Supervisor",
    role: "workplace_supervisor",
    signedAt: nowIso(),
    contentHash,
    assignmentId: assignment.id,
    studentEmail: normStudent,
    weekStart,
    remark,
  };

  return {
    ok: true,
    state: {
      ...state,
      signOffs: [signOff, ...state.signOffs],
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: supervisorEmail,
          action: "SIGN_WEEKLY_LOGBOOK",
          details: { studentEmail: normStudent, weekStart, contentHash },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function proposeRevision(
  studentEmail: string,
  date: string,
  summary: string,
  skills: string,
  state: AccountContractState
): ContractResult {
  const normStudent = normalizeEmail(studentEmail);
  const entry = state.dailyEntries.find(
    (e) => normalizeEmail(e.studentEmail) === normStudent && e.date === date
  );
  if (!entry) return { ok: false, error: "Daily entry not found", state };

  const currentRevision: DailyEntryRevision = {
    version: entry.version,
    summary: entry.summary,
    skills: entry.skills,
    proposedAt: nowIso(),
    proposedBy: normStudent,
    status: entry.status,
    feedback: entry.feedback,
    reviewedBy: entry.reviewedBy,
    reviewedAt: entry.reviewedAt,
  };

  const updatedEntry: DailyEntry = {
    ...entry,
    version: entry.version + 1,
    summary: summary.trim(),
    skills: skills.trim(),
    status: "submitted",
    feedback: undefined,
    reviewedBy: undefined,
    reviewedAt: undefined,
    revisions: [...entry.revisions, currentRevision],
  };

  return {
    ok: true,
    state: {
      ...state,
      dailyEntries: state.dailyEntries.map((e) => (e.id === entry.id ? updatedEntry : e)),
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: studentEmail,
          action: "PROPOSE_REVISION",
          details: { date, newVersion: updatedEntry.version },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function acceptRevision(
  supervisorEmail: string,
  studentEmail: string,
  date: string,
  state: AccountContractState
): ContractResult {
  return reviewDailyEntry(supervisorEmail, studentEmail, date, "approved", "Revision reviewed and accepted", state);
}

export function handleHandoverException(
  actorEmail: string,
  orgId: string,
  handoverTaskId: string,
  decision: "approve" | "reject" | "reassign",
  notes: string,
  state: AccountContractState
): ContractResult {
  const task = state.handoverTasks.find((t) => t.id === handoverTaskId);
  if (!task) return { ok: false, error: "Handover task not found", state };

  // Actor must have intake or assignment capability to resolve handovers
  const permCheck = checkPermission(actorEmail, orgId, "assignment", { unitId: task.branchId }, state);
  if (!permCheck.allowed) {
    return { ok: false, error: permCheck.reason ?? "Permission denied to resolve handover task", state };
  }

  const updatedTasks = state.handoverTasks.map((t) =>
    t.id === handoverTaskId
      ? {
          ...t,
          status: "resolved" as const,
          exceptionDecision: {
            decidedBy: actorEmail,
            decision,
            notes,
            decidedAt: nowIso(),
          },
        }
      : t
  );

  return {
    ok: true,
    state: {
      ...state,
      handoverTasks: updatedTasks,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "HANDLE_HANDOVER_EXCEPTION",
          details: { handoverTaskId, decision, notes },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export interface SignUpDetails {
  website?: string;
  officialEmail?: string;
  physicalAddress?: string;
  applicantName?: string;
  organizationSize?: "Small" | "Medium" | "Large";
  trainingModel?: "internship" | "learning_centre" | "both";
}

export function adminAddInstitution(
  adminEmail: string,
  input: {
    name: string;
    officialContactEmail: string;
    intendedOwnerEmail: string;
    intendedOwnerName: string;
    domain?: string;
    evidenceRecord?: string;
  },
  state: AccountContractState
): ContractResult {
  const normAdmin = normalizeEmail(adminEmail);
  const isAdmin =
    normAdmin === "admin@siwit.test" ||
    state.memberships.some(
      (m) => normalizeEmail(m.userEmail) === normAdmin && m.roles.includes("platform_admin") && m.active
    );
  if (!isAdmin) {
    return { ok: false, error: "Only platform administrators can add institutions", state };
  }

  const schoolName = input.name?.trim();
  if (!schoolName || schoolName.length < 3 || schoolName.length > 160) {
    return { ok: false, error: "School name must be between 3 and 160 characters", state };
  }

  const normContact = normalizeEmail(input.officialContactEmail || "");
  if (!normContact || !normContact.includes("@")) {
    return { ok: false, error: "A valid official contact email is required", state };
  }

  const normIntendedOwner = normalizeEmail(input.intendedOwnerEmail || "");
  if (!normIntendedOwner || !normIntendedOwner.includes("@")) {
    return { ok: false, error: "A valid intended school administrator email is required", state };
  }
  if (roleAssignmentConflict(state, normIntendedOwner, "institution_owner")) return { ok: false, error: ROLE_CONFLICT_MESSAGE, state };

  const intendedName = input.intendedOwnerName?.trim();
  if (!intendedName || intendedName.length < 2) {
    return { ok: false, error: "Intended school administrator name is required", state };
  }

  const normLowerName = schoolName.toLowerCase();
  const nameDuplicate = state.organizations.some(
    (o) => o.type === "institution" && o.name.trim().toLowerCase() === normLowerName
  );
  if (nameDuplicate) {
    return { ok: false, error: `An institution named "${schoolName}" already exists`, state };
  }

  const normDomain = input.domain?.trim().toLowerCase();
  if (normDomain) {
    const domainDuplicate = state.organizations.some(
      (o) => o.type === "institution" && o.metadata?.schoolDomain?.trim().toLowerCase() === normDomain
    );
    if (domainDuplicate) {
      return { ok: false, error: `An institution with domain "${input.domain?.trim()}" already exists`, state };
    }
  }

  const newOrgId = `institution-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const hasEvidence = Boolean(input.evidenceRecord?.trim());
  const verificationStatus: VerificationState = hasEvidence ? "verified" : "pending";
  const verificationHistory: VerificationRecord[] = hasEvidence
    ? [
        {
          adminEmail: normAdmin,
          decision: "verified",
          reason: "Platform administrator verified institution authority record upon administrative creation",
          evidence: input.evidenceRecord!.trim(),
          timestamp: nowIso(),
        },
      ]
    : [];

  const newOrg: Organization = {
    id: newOrgId,
    name: schoolName,
    type: "institution",
    ownerEmail: normIntendedOwner,
    createdByAdminEmail: normAdmin,
    intendedOwnerEmail: normIntendedOwner,
    intendedOwnerName: intendedName,
    officialContactEmail: normContact,
    ownerClaimed: false,
    verificationStatus,
    verificationHistory,
    units: [],
    departments: ["General"],
    published: hasEvidence,
    metadata: {
      officialContactEmail: normContact,
      schoolDomain: input.domain?.trim(),
      institutionAuthorityRecord: input.evidenceRecord?.trim(),
      intendedOwnerName: intendedName,
      applicantAuthority: intendedName,
    },
  };

  const ownerToken = `tok-owner-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const ownerInvitation: Invitation = {
    id: `inv-owner-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    organizationId: newOrgId,
    recipientEmail: normIntendedOwner,
    recipientName: intendedName,
    inviterEmail: normAdmin,
    role: "institution_owner",
    capabilities: [
      "staff_access_management",
      "template_publish",
      "billing_management",
      "transfer_ownership",
      "roster_management",
    ],
    scope: { institutionId: newOrgId },
    token: ownerToken,
    expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    status: "pending",
  };

  return {
    ok: true,
    value: { orgId: newOrgId, token: ownerToken, organization: newOrg },
    state: {
      ...state,
      organizations: [...state.organizations, newOrg],
      invitations: [...state.invitations, ownerInvitation],
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: adminEmail,
          action: "ADMIN_ADD_INSTITUTION",
          details: {
            orgId: newOrgId,
            name: schoolName,
            officialContactEmail: normContact,
            intendedOwnerEmail: normIntendedOwner,
            intendedOwnerName: intendedName,
            domain: input.domain,
            verified: hasEvidence,
          },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function claimInstitutionOwner(
  ownerEmail: string,
  orgId: string,
  state: AccountContractState
): ContractResult {
  const normOwner = normalizeEmail(ownerEmail);
  const org = state.organizations.find((o) => o.id === orgId);
  if (!org) {
    return { ok: false, error: "Institution not found", state };
  }

  if (org.type !== "institution") {
    return { ok: false, error: "Organization is not an institution", state };
  }

  if (org.verificationStatus === "suspended" || org.verificationStatus === "rejected") {
    return { ok: false, error: `Institution is currently ${org.verificationStatus}. Cannot claim ownership.`, state };
  }

  const intended = normalizeEmail(org.intendedOwnerEmail || org.ownerEmail);
  if (intended !== normOwner) {
    return { ok: false, error: "Claimant email does not match intended institution owner", state };
  }

  if (org.ownerClaimed) {
    return { ok: false, error: "Institution ownership has already been claimed", state };
  }
  if (roleAssignmentConflict(state, normOwner, "institution_owner")) return { ok: false, error: ROLE_CONFLICT_MESSAGE, state };

  const updatedOrgs = state.organizations.map((o) =>
    o.id === orgId
      ? {
          ...o,
          ownerEmail: normOwner,
          ownerClaimed: true,
          ownerClaimedAt: nowIso(),
        }
      : o
  );

  const updatedInvitations = state.invitations.map((i) =>
    i.organizationId === orgId &&
    normalizeEmail(i.recipientEmail) === normOwner &&
    i.role === "institution_owner" &&
    i.status === "pending"
      ? { ...i, status: "accepted" as const }
      : i
  );

  const ownerCapabilities: Capability[] = [
    "staff_access_management",
    "template_publish",
    "billing_management",
    "transfer_ownership",
    "roster_management",
  ];

  const ownerGrants: Grant[] = ownerCapabilities.map((cap) => ({
    id: `g-io-${Date.now()}-${cap}`,
    capability: cap,
    scope: { institutionId: orgId },
    grantedBy: "system",
    grantedAt: nowIso(),
  }));

  const existingMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normOwner && m.organizationId === orgId
  );

  let updatedMemberships: Membership[];
  if (existingMem) {
    updatedMemberships = state.memberships.map((m) =>
      m.id === existingMem.id
        ? {
            ...m,
            roles: ["institution_owner"],
            grants: [...(m.active ? m.grants : []), ...ownerGrants],
            active: true,
            userName: org.intendedOwnerName || m.userName,
          }
        : m
    );
  } else {
    const newOwnerMem: Membership = {
      id: `mem-owner-${Date.now()}-${normOwner}`,
      userEmail: normOwner,
      userName: org.intendedOwnerName || normOwner,
      organizationId: orgId,
      organizationType: "institution",
      roles: ["institution_owner"],
      grants: ownerGrants,
      active: true,
      joinedAt: nowIso(),
    };
    updatedMemberships = [...state.memberships, newOwnerMem];
  }

  return {
    ok: true,
    state: {
      ...state,
      organizations: updatedOrgs,
      invitations: updatedInvitations,
      memberships: updatedMemberships,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: ownerEmail,
          action: "CLAIM_INSTITUTION_OWNER",
          details: { orgId, ownerEmail: normOwner },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function signUpAccount(
  email: string,
  entityType: EntityType,
  orgName: string,
  state: AccountContractState,
  details?: SignUpDetails
): ContractResult {
  const normEmail = normalizeEmail(email);

  // Public registration offers ONLY Institution and Business
  if (entityType !== "institution" && entityType !== "business") {
    return { ok: false, error: "Public registration is only permitted for Institution or Business", state };
  }

  if (state.organizations.some((o) => normalizeEmail(o.ownerEmail) === normEmail)) {
    return { ok: false, error: "An organization already exists for this owner email", state };
  }
  const ownerRole: RolePreset = entityType === "business" ? "business_owner" : "institution_owner";
  if (roleAssignmentConflict(state, normEmail, ownerRole)) return { ok: false, error: ROLE_CONFLICT_MESSAGE, state };

  const orgId = `${entityType}-${Date.now()}`;
  const initialUnits: BusinessUnit[] =
    entityType === "business" && details?.physicalAddress
      ? [
          {
            id: `branch-${Date.now()}`,
            businessId: orgId,
            name: `${orgName.trim()} Training Site`,
            type: "branch",
            parentId: null,
            address: details.physicalAddress,
            isTrainingSite: true,
          },
        ]
      : [];

  const newOrg: Organization = {
    id: orgId,
    name: orgName.trim(),
    type: entityType,
    ownerEmail: normEmail,
    verificationStatus: "pending",
    verificationHistory: [],
    units: initialUnits,
    departments: entityType === "institution" ? ["General"] : [],
    metadata: details
      ? {
          website: details.website,
          businessEmail: details.officialEmail ?? normEmail,
          physicalAddress: details.physicalAddress,
          applicantAuthority: details.applicantName,
          organizationSize: details.organizationSize,
          trainingModel: details.trainingModel,
        }
      : undefined,
  };

  const newMem: Membership = {
    id: `mem-${Date.now()}-${normEmail}`,
    userEmail: normEmail,
    userName: details?.applicantName,
    organizationId: orgId,
    organizationType: entityType,
    roles: [ownerRole],
    grants: [],
    active: true,
    joinedAt: nowIso(),
  };

  return {
    ok: true,
    state: {
      ...state,
      organizations: [...state.organizations, newOrg],
      memberships: [...state.memberships, newMem],
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: email,
          action: "SIGN_UP_ORGANIZATION",
          details: { orgId, orgName, entityType, ...details },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function claimInvitation(
  userEmail: string,
  token: string,
  state: AccountContractState
): ContractResult {
  const normEmail = normalizeEmail(userEmail);
  const invitation = state.invitations.find((i) => i.token === token);
  if (!invitation) return { ok: false, error: "Invalid invitation token", state };

  if (invitation.status !== "pending") {
    return { ok: false, error: `Invitation is no longer pending (status: ${invitation.status})`, state };
  }

  if (!Number.isFinite(Date.parse(invitation.expiresAt)) || Date.parse(invitation.expiresAt) <= Date.now()) {
    return { ok: false, error: "Invitation has expired", state };
  }

  if (normalizeEmail(invitation.recipientEmail) !== normEmail) {
    return { ok: false, error: "Invitation recipient email does not match authenticated user", state };
  }
  if (roleAssignmentConflict(state, normEmail, invitation.role)) return { ok: false, error: ROLE_CONFLICT_MESSAGE, state };

  const org = state.organizations.find((o) => o.id === invitation.organizationId);
  if (!org || org.verificationStatus !== "verified") {
    return { ok: false, error: "Organization is not verified, is suspended or missing. Cannot activate invitation.", state };
  }

  if (invitation.role === "workplace_supervisor") {
    const siteId = invitation.scope.branchId || invitation.scope.unitId;
    if (!siteId || !org.units.some((unit) => unit.id === siteId && unit.isTrainingSite && unit.address?.trim())) return { ok: false, error: "Invitation training site is no longer approved.", state };
    const permission = checkPermission(invitation.inviterEmail, org.id, "grant_supervisor", { unitId: siteId, branchId: siteId }, state);
    if (!permission.allowed) return { ok: false, error: "Inviter no longer has supervisor appointment authority at this site.", state };
    if (invitation.capabilities.some((capability) => capability !== "sign_logbook" && capability !== "accept_and_supervise")) return { ok: false, error: "Supervisor invitation contains unrelated authority.", state };
  }

  const grants: Grant[] = invitation.capabilities.map((capability) => ({
    id: `grant-inv-${crypto.randomUUID()}`,
    capability,
    scope: invitation.scope,
    grantedBy: invitation.inviterEmail,
    grantedAt: nowIso(),
    allowedSubordinateRoles: invitation.allowedSubordinateRoles,
  }));

  const existingMember = state.memberships.find((member) => normalizeEmail(member.userEmail) === normEmail && member.organizationId === org.id);

  const newMem: Membership = {
    id: `mem-inv-${Date.now()}`,
    userEmail: normEmail,
    userName: invitation.recipientName ?? existingMember?.userName,
    organizationId: invitation.organizationId,
    organizationType: org.type,
    roles: [invitation.role],
    grants: [...(existingMember?.active ? existingMember.grants : []), ...grants],
    active: true,
    joinedAt: nowIso(),
    unitId: invitation.scope.unitId,
    department: invitation.scope.department,
  };

  const updatedInvitations = state.invitations.map((i) =>
    i.id === invitation.id ? { ...i, status: "accepted" as const } : i
  );

  const updatedOrganizations = invitation.role === "institution_owner"
    ? state.organizations.map((o) =>
        o.id === org.id
          ? {
              ...o,
              ownerEmail: normEmail,
              ownerClaimed: true,
              ownerClaimedAt: nowIso(),
            }
          : o
      )
    : state.organizations;

  return {
    ok: true,
    state: {
      ...state,
      organizations: updatedOrganizations,
      memberships: existingMember
        ? state.memberships.map((member) => member.id === existingMember.id ? { ...newMem, id: member.id, joinedAt: member.joinedAt } : member)
        : [...state.memberships, newMem],
      invitations: updatedInvitations,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: userEmail,
          action: "CLAIM_INVITATION",
          details: { invitationId: invitation.id, organizationId: org.id },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function claimRosterRecord(
  studentEmail: string,
  recordIdOrMatric?: string | AccountContractState,
  possibleState?: AccountContractState
): ContractResult {
  let state: AccountContractState;
  let identifier: string | undefined;

  if (typeof recordIdOrMatric === "object" && recordIdOrMatric !== null && possibleState === undefined) {
    state = recordIdOrMatric as AccountContractState;
    identifier = undefined;
  } else {
    identifier = typeof recordIdOrMatric === "string" ? recordIdOrMatric : undefined;
    state = possibleState!;
  }

  const normEmail = normalizeEmail(studentEmail);

  let record: StudentRosterRecord | undefined;
  if (identifier) {
    const normId = identifier.trim().toUpperCase();
    record = state.rosterRecords.find(
      (r) =>
        normalizeEmail(r.email) === normEmail &&
        (r.id === identifier.trim() || r.matricNumber.trim().toUpperCase() === normId)
    );
  } else {
    record = state.rosterRecords.find((r) => normalizeEmail(r.email) === normEmail);
  }

  if (!record) {
    return { ok: false, error: "No matching student roster record found", state };
  }
  if (roleAssignmentConflict(state, normEmail, "student")) return { ok: false, error: ROLE_CONFLICT_MESSAGE, state };

  if (record.status === "deactivated") {
    return { ok: false, error: "Student roster record has been deactivated by institution", state };
  }

  const org = state.organizations.find((o) => o.id === record!.institutionId);
  if (!org || org.verificationStatus !== "verified") {
    return { ok: false, error: "Institution is not verified", state };
  }

  // Legacy student records missing full name cannot be claimed without the school completing it; student cannot fabricate defaults
  if (!record.fullName || !record.fullName.trim()) {
    return {
      ok: false,
      error: "Legacy student record is missing full name. Must be completed by your institution before claiming.",
      state,
    };
  }

  // Student CANNOT override or modify full name or matric number: they come directly from record!
  const studentFullName = record.fullName.trim();

  const existingMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normEmail && m.organizationId === record!.institutionId
  );

  let updatedMemberships: Membership[];
  if (existingMem) {
    updatedMemberships = state.memberships.map((m) =>
      m.id === existingMem.id
        ? {
            ...m,
            userName: studentFullName,
            roles: ["student"],
            grants: m.active ? m.grants : [],
            active: true,
            department: record!.department,
          }
        : m
    );
  } else {
    const studentMem: Membership = {
      id: `mem-student-${Date.now()}-${normEmail}`,
      userEmail: normEmail,
      userName: studentFullName,
      organizationId: record.institutionId,
      organizationType: "institution",
      roles: ["student"],
      grants: [
        {
          id: `grant-student-${Date.now()}`,
          capability: "submit_work",
          scope: { institutionId: record.institutionId, studentId: normEmail },
          grantedBy: "system-roster",
          grantedAt: nowIso(),
        },
        {
          id: `grant-student-att-${Date.now()}`,
          capability: "claim_attendance",
          scope: { institutionId: record.institutionId, studentId: normEmail },
          grantedBy: "system-roster",
          grantedAt: nowIso(),
        },
        {
          id: `grant-student-exp-${Date.now()}`,
          capability: "export_records",
          scope: { institutionId: record.institutionId, studentId: normEmail },
          grantedBy: "system-roster",
          grantedAt: nowIso(),
        },
      ],
      active: true,
      joinedAt: nowIso(),
      department: record.department,
    };
    updatedMemberships = [...state.memberships, studentMem];
  }

  const updatedRoster = state.rosterRecords.map((r) =>
    r.id === record!.id || (r.email === record!.email && r.institutionId === record!.institutionId)
      ? {
          ...r,
          status: "claimed" as const,
          invitationStatus: "claimed" as const,
          claimedByUserId: normEmail,
          claimedAt: nowIso(),
        }
      : r
  );

  return {
    ok: true,
    state: {
      ...state,
      memberships: updatedMemberships,
      rosterRecords: updatedRoster,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: studentEmail,
          action: "CLAIM_ROSTER_RECORD",
          details: {
            recordId: record.id,
            matricNumber: record.matricNumber,
            fullName: studentFullName,
            institutionId: record.institutionId,
          },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function updateStudentPersonalProfile(
  studentEmail: string,
  updates: Record<string, unknown>,
  state: AccountContractState
): ContractResult {
  const normStudent = normalizeEmail(studentEmail);

  // Student cannot create, overwrite or change school-controlled fields through profile editing
  const protectedFields = [
    "fullName",
    "fullname",
    "name",
    "matricNumber",
    "matricnumber",
    "matric",
    "registrationNumber",
    "regNumber",
    "institutionName",
    "institution",
    "department",
    "course",
    "session",
  ];

  for (const field of protectedFields) {
    if (field in updates && updates[field] !== undefined) {
      return {
        ok: false,
        error: "Provided by your institution. Contact your school for corrections.",
        state,
      };
    }
  }

  const allowedUpdates: { photoUrl?: string; phone?: string; bio?: string } = {};
  if (typeof updates.photoUrl === "string") allowedUpdates.photoUrl = updates.photoUrl.trim();
  if (typeof updates.phone === "string") allowedUpdates.phone = updates.phone.trim();
  if (typeof updates.bio === "string") allowedUpdates.bio = updates.bio.trim();

  return {
    ok: true,
    message: "Student personal profile updated successfully",
    value: allowedUpdates,
    state: {
      ...state,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: studentEmail,
          action: "UPDATE_STUDENT_PERSONAL_PROFILE",
          details: { studentEmail: normStudent, allowedUpdates },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function addRosterStudent(
  actorEmail: string,
  orgId: string,
  student: {
    fullName?: string;
    matricNumber: string;
    email: string;
    department: string;
    session: string;
    course?: string;
  },
  state: AccountContractState
): ContractResult {
  const normEmail = normalizeEmail(student.email);
  if (!normEmail || !normEmail.includes("@")) {
    return { ok: false, error: "Valid student email is required", state };
  }

  const normMatric = student.matricNumber?.trim().toUpperCase();
  if (!normMatric) {
    return { ok: false, error: "Student registration/matriculation number is required and cannot be empty", state };
  }

  const fullName = student.fullName?.trim();
  if (!fullName) {
    return { ok: false, error: "Student full name is required and cannot be empty", state };
  }

  const entCheck = checkInstitutionEntitlementAccess(actorEmail, orgId, "academic_read", state);
  if (!entCheck.allowed) {
    return { ok: false, error: entCheck.reason ?? "Institution entitlement has lapsed", state };
  }

  const permCheck = checkPermission(
    actorEmail,
    orgId,
    "roster_management",
    { department: student.department, session: student.session },
    state
  );
  if (!permCheck.allowed) {
    return { ok: false, error: permCheck.reason ?? "Actor lacks roster_management capability in scope", state };
  }
  if (roleAssignmentConflict(state, normEmail, "student")) return { ok: false, error: ROLE_CONFLICT_MESSAGE, state };

  // Duplicate email check within same institution
  if (state.rosterRecords.some((r) => normalizeEmail(r.email) === normEmail && r.institutionId === orgId)) {
    return { ok: false, error: "A student record with this email already exists in this institution's roster", state };
  }

  // Duplicate matric number check within same institution and session
  if (
    state.rosterRecords.some(
      (r) =>
        r.institutionId === orgId &&
        r.session.trim().toLowerCase() === student.session.trim().toLowerCase() &&
        r.matricNumber.trim().toUpperCase() === normMatric
    )
  ) {
    return { ok: false, error: "A student record with this matriculation number already exists in this academic session", state };
  }

  const org = state.organizations.find((o) => o.id === orgId);
  const assignedTmplId = org?.assignedTemplateId;
  const assignedTmpl = assignedTmplId ? state.templates.find((t) => t.id === assignedTmplId) : undefined;

  const recordId = `roster-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const newRecord: StudentRosterRecord = {
    id: recordId,
    fullName,
    email: normEmail,
    matricNumber: normMatric,
    department: student.department.trim(),
    course: student.course?.trim() || student.department.trim(),
    session: student.session.trim(),
    institutionId: orgId,
    status: "eligible",
    invitationStatus: "sent",
    corrections: [],
    pinnedTemplateId: assignedTmplId,
    pinnedTemplateVersion: assignedTmpl?.version ?? (assignedTmplId ? 1 : undefined),
  };

  return {
    ok: true,
    value: newRecord,
    state: {
      ...state,
      rosterRecords: [...state.rosterRecords, newRecord],
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "ADD_ROSTER_STUDENT",
          details: {
            id: recordId,
            orgId,
            fullName,
            studentEmail: normEmail,
            matricNumber: normMatric,
            department: student.department,
            session: student.session,
            course: newRecord.course,
          },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export const addStudentToRoster = addRosterStudent;

export function resendStudentInvitation(
  actorEmail: string,
  orgId: string,
  recordId: string,
  state: AccountContractState
): ContractResult {
  const record = state.rosterRecords.find(
    (r) =>
      (r.id === recordId || r.email === recordId || r.matricNumber.toUpperCase() === recordId.toUpperCase()) &&
      r.institutionId === orgId
  );
  if (!record) {
    return { ok: false, error: "Student roster record not found in specified institution", state };
  }

  if (record.status === "deactivated") {
    return { ok: false, error: "Cannot resend invitation for deactivated student record", state };
  }

  const entCheck = checkInstitutionEntitlementAccess(actorEmail, orgId, "academic_read", state);
  if (!entCheck.allowed) {
    return { ok: false, error: entCheck.reason ?? "Institution entitlement has lapsed", state };
  }

  const permCheck = checkPermission(
    actorEmail,
    orgId,
    "roster_management",
    { department: record.department, session: record.session },
    state
  );
  if (!permCheck.allowed) {
    return { ok: false, error: permCheck.reason ?? "Actor lacks roster_management capability in scope", state };
  }

  const updatedRecords = state.rosterRecords.map((r) =>
    r.id === record.id
      ? {
          ...r,
          invitationStatus: "sent" as const,
          invitationDeliveryError: undefined,
        }
      : r
  );

  return {
    ok: true,
    state: {
      ...state,
      rosterRecords: updatedRecords,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "RESEND_STUDENT_INVITATION",
          details: { recordId: record.id, studentEmail: record.email, orgId },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function correctRosterStudentIdentity(
  actorEmail: string,
  orgId: string,
  recordId: string,
  updates: {
    fullName?: string;
    matricNumber?: string;
    email?: string;
    department?: string;
    course?: string;
    session?: string;
  },
  reason: string,
  state: AccountContractState
): ContractResult {
  if (!reason || !reason.trim()) {
    return { ok: false, error: "A mandatory, clear justification reason is required for identity corrections", state };
  }

  const record = state.rosterRecords.find(
    (r) =>
      (r.id === recordId || r.email === recordId || r.matricNumber.toUpperCase() === recordId.toUpperCase()) &&
      r.institutionId === orgId
  );
  if (!record) {
    return { ok: false, error: "Student roster record not found in specified institution", state };
  }

  if (record.institutionId !== orgId) {
    return { ok: false, error: "Cross-school roster correction rejected", state };
  }

  // Self-correction prevention: A student who also holds a staff role cannot change their own school-controlled identity
  if (normalizeEmail(actorEmail) === normalizeEmail(record.email)) {
    return { ok: false, error: "Students cannot correct their own school-controlled identity details", state };
  }

  // Reviewer status ALONE grants NO identity edit permission! Must have roster_management or be institution owner.
  const isOwner = state.organizations.some(
    (o) => o.id === orgId && normalizeEmail(o.ownerEmail) === normalizeEmail(actorEmail)
  );
  if (!isOwner) {
    const permCheck = checkPermission(
      actorEmail,
      orgId,
      "roster_management",
      { department: record.department, session: record.session },
      state
    );
    if (!permCheck.allowed) {
      return { ok: false, error: "Reviewer or unauthorized status grants no identity-edit permission. Requires roster_management capability.", state };
    }
  }

  const oldValues = {
    fullName: record.fullName,
    matricNumber: record.matricNumber,
    email: record.email,
    department: record.department,
    course: record.course,
    session: record.session,
  };

  const newValues = {
    fullName: updates.fullName?.trim() || record.fullName,
    matricNumber: updates.matricNumber?.trim().toUpperCase() || record.matricNumber,
    email: updates.email ? normalizeEmail(updates.email) : record.email,
    department: updates.department?.trim() || record.department,
    course: updates.course?.trim() || record.course,
    session: updates.session?.trim() || record.session,
  };

  if (newValues.email !== record.email) {
    if (roleAssignmentConflict(state, newValues.email, "student")) return { ok: false, error: ROLE_CONFLICT_MESSAGE, state };
    const emailConflict = state.rosterRecords.some(
      (r) => r.id !== record.id && r.institutionId === orgId && normalizeEmail(r.email) === newValues.email
    );
    if (emailConflict) {
      return { ok: false, error: "A student record with the updated email already exists in this institution", state };
    }
  }

  if (newValues.matricNumber !== record.matricNumber) {
    const matricConflict = state.rosterRecords.some(
      (r) =>
        r.id !== record.id &&
        r.institutionId === orgId &&
        r.session.trim().toLowerCase() === newValues.session.trim().toLowerCase() &&
        r.matricNumber.trim().toUpperCase() === newValues.matricNumber
    );
    if (matricConflict) {
      return { ok: false, error: "A student record with the updated matriculation number already exists in this session", state };
    }
  }

  const correction: StudentIdentityCorrection = {
    actorEmail: normalizeEmail(actorEmail),
    timestamp: nowIso(),
    reason: reason.trim(),
    oldValues,
    newValues,
  };

  let updatedInvitations = state.invitations;
  if (newValues.email !== record.email) {
    updatedInvitations = state.invitations.map((i) =>
      i.organizationId === orgId && normalizeEmail(i.recipientEmail) === normalizeEmail(record.email) && i.status === "pending"
        ? { ...i, status: "revoked" as const }
        : i
    );
  }

  let updatedMemberships = state.memberships;
  if (record.status === "claimed") {
    updatedMemberships = state.memberships.map((m) =>
      m.organizationId === orgId && m.roles[0] === "student" && normalizeEmail(m.userEmail) === normalizeEmail(record.email)
        ? {
            ...m,
            userName: newValues.fullName,
            userEmail: newValues.email,
            department: newValues.department,
          }
        : m
    );
  }

  const updatedRecords = state.rosterRecords.map((r) =>
    r.id === record.id
      ? {
          ...r,
          ...newValues,
          corrections: [...(r.corrections ?? []), correction],
        }
      : r
  );

  return {
    ok: true,
    state: {
      ...state,
      rosterRecords: updatedRecords,
      memberships: updatedMemberships,
      invitations: updatedInvitations,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "CORRECT_ROSTER_STUDENT_IDENTITY",
          details: {
            recordId: record.id,
            orgId,
            reason: reason.trim(),
            oldValues,
            newValues,
          },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function deactivateRosterStudent(
  actorEmail: string,
  orgId: string,
  studentEmail: string,
  reason: string,
  state: AccountContractState
): ContractResult {
  const normStudent = normalizeEmail(studentEmail);
  const record = state.rosterRecords.find(
    (r) => normalizeEmail(r.email) === normStudent && r.institutionId === orgId
  );
  if (!record) {
    return { ok: false, error: "Student roster record not found", state };
  }

  const permCheck = checkPermission(
    actorEmail,
    orgId,
    "roster_management",
    { department: record.department, session: record.session },
    state
  );
  if (!permCheck.allowed) {
    return { ok: false, error: permCheck.reason ?? "Actor lacks roster_management capability in scope", state };
  }

  const updatedRecords = state.rosterRecords.map((r) =>
    normalizeEmail(r.email) === normStudent && r.institutionId === orgId
      ? { ...r, status: "deactivated" as const, deactivatedReason: reason }
      : r
  );

  return {
    ok: true,
    state: {
      ...state,
      rosterRecords: updatedRecords,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "DEACTIVATE_ROSTER_STUDENT",
          details: { orgId, studentEmail: normStudent, reason },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function inviteInstitutionStaff(
  actorEmail: string,
  orgId: string,
  targetEmail: string,
  targetName: string,
  role: RolePreset,
  scope: GrantScope,
  state: AccountContractState
): ContractResult {
  const normTarget = normalizeEmail(targetEmail);
  const canManage = canManageRole(actorEmail, orgId, normTarget, role, scope, state);
  if (!canManage.allowed) {
    return { ok: false, error: canManage.reason ?? "Permission denied to assign this role", state };
  }
  if (roleAssignmentConflict(state, normTarget, role)) return { ok: false, error: ROLE_CONFLICT_MESSAGE, state };

  const entCheck = checkInstitutionEntitlementAccess(actorEmail, orgId, "academic_read", state);
  if (!entCheck.allowed) {
    return { ok: false, error: "Cannot invite staff: institution entitlement has lapsed", state };
  }

  const roleCapabilityMap: Record<string, Capability[]> = {
    staff_access_manager: ["staff_access_management"],
    roster_manager: ["roster_management"],
    reviewer: ["academic_review"],
    visiting_officer: ["visiting_officer"],
    announcement_publisher: ["announcement_publish"],
    template_editor: ["template_edit"],
    billing_manager: ["billing_management"],
  };

  const capabilities = roleCapabilityMap[role] ?? ["academic_review"];
  const token = `tok-staff-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

  const newInvitation: Invitation = {
    id: `inv-staff-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    organizationId: orgId,
    recipientEmail: normTarget,
    recipientName: targetName.trim() || normTarget,
    inviterEmail: normalizeEmail(actorEmail),
    role,
    capabilities,
    scope: { ...scope, institutionId: orgId },
    token,
    expiresAt,
    status: "pending",
  };

  return {
    ok: true,
    value: token,
    state: {
      ...state,
      invitations: [...state.invitations, newInvitation],
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "INVITE_INSTITUTION_STAFF",
          details: { orgId, targetEmail: normTarget, role, scope, token, expiresAt },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function claimInstitutionStaffInvitation(
  userEmail: string,
  token: string,
  state: AccountContractState
): ContractResult {
  const normEmail = normalizeEmail(userEmail);
  const invitation = state.invitations.find((i) => i.token === token);
  if (!invitation) {
    return { ok: false, error: "Invalid invitation token", state };
  }

  if (invitation.status !== "pending") {
    return { ok: false, error: `Invitation is no longer pending (status: ${invitation.status})`, state };
  }

  if (!Number.isFinite(Date.parse(invitation.expiresAt)) || Date.parse(invitation.expiresAt) <= Date.now()) {
    return { ok: false, error: "Invitation has expired", state };
  }

  if (normalizeEmail(invitation.recipientEmail) !== normEmail) {
    return { ok: false, error: "Invitation recipient email does not match authenticated user", state };
  }
  if (roleAssignmentConflict(state, normEmail, invitation.role)) return { ok: false, error: ROLE_CONFLICT_MESSAGE, state };

  const org = state.organizations.find((o) => o.id === invitation.organizationId);
  if (!org || org.verificationStatus !== "verified") {
    return { ok: false, error: "Organization is not verified, is suspended or missing. Cannot activate invitation.", state };
  }

  const entCheck = checkInstitutionEntitlementAccess(userEmail, org.id, "academic_read", state);
  if (!entCheck.allowed) {
    return { ok: false, error: "Institution entitlement has lapsed. Cannot activate staff membership.", state };
  }

  const isInviterOwner = normalizeEmail(org.ownerEmail) === normalizeEmail(invitation.inviterEmail);
  const inviterMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normalizeEmail(invitation.inviterEmail) && m.organizationId === org.id && m.active
  );
  if (!isInviterOwner && !inviterMem) {
    return { ok: false, error: "Inviter is no longer an active authorized member of this institution", state };
  }

  const grants: Grant[] = invitation.capabilities.map((capability) => ({
    id: `grant-inst-inv-${Date.now()}-${capability}`,
    capability,
    scope: invitation.scope,
    grantedBy: invitation.inviterEmail,
    grantedAt: nowIso(),
    allowedSubordinateRoles: invitation.allowedSubordinateRoles,
  }));

  const existingMember = state.memberships.find(
    (member) => normalizeEmail(member.userEmail) === normEmail && member.organizationId === org.id
  );

  const updatedMemberships = existingMember
    ? state.memberships.map((m) =>
        m.id === existingMember.id
          ? {
              ...m,
              roles: [invitation.role],
              grants: [...(m.active ? m.grants : []), ...grants],
              active: true,
              userName: invitation.recipientName ?? m.userName,
              department: invitation.scope.department ?? m.department,
            }
          : m
      )
    : [
        ...state.memberships,
        {
          id: `mem-staff-${Date.now()}-${normEmail}`,
          userEmail: normEmail,
          userName: invitation.recipientName ?? normEmail,
          organizationId: org.id,
          organizationType: org.type,
          roles: [invitation.role],
          grants,
          active: true,
          joinedAt: nowIso(),
          department: invitation.scope.department,
        },
      ];

  const updatedInvitations = state.invitations.map((i) =>
    i.id === invitation.id ? { ...i, status: "accepted" as const } : i
  );

  return {
    ok: true,
    state: {
      ...state,
      memberships: updatedMemberships,
      invitations: updatedInvitations,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: userEmail,
          action: "CLAIM_INSTITUTION_STAFF_INVITATION",
          details: { invitationId: invitation.id, organizationId: org.id, role: invitation.role },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function submitInstitutionalReview(
  reviewerEmail: string,
  institutionId: string,
  studentEmail: string,
  period: string,
  recordVersion: number,
  decision: "approved" | "needs_changes",
  remarks: string,
  state: AccountContractState
): ContractResult {
  const normReviewer = normalizeEmail(reviewerEmail);
  const normStudent = normalizeEmail(studentEmail);

  if (denySelfReview(normReviewer, normStudent)) {
    return { ok: false, error: "Academic reviewers cannot review their own submissions", state };
  }

  if (!remarks || !remarks.trim()) {
    return { ok: false, error: "Review remarks are mandatory", state };
  }

  const entCheck = checkInstitutionEntitlementAccess(reviewerEmail, institutionId, "academic_review", state);
  if (!entCheck.allowed) {
    return { ok: false, error: entCheck.reason ?? "Institution entitlement has lapsed", state };
  }

  const studentRoster = state.rosterRecords.find(
    (r) => normalizeEmail(r.email) === normStudent && r.institutionId === institutionId
  );
  const studentMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normStudent && m.organizationId === institutionId
  );
  if (!studentRoster && !studentMem) {
    return { ok: false, error: "Student does not belong to this institution: cross-school review rejected", state };
  }

  const studentDept = studentRoster?.department ?? studentMem?.department;

  const permCheck = checkPermission(
    reviewerEmail,
    institutionId,
    "academic_review",
    { department: studentDept },
    state
  );
  if (!permCheck.allowed) {
    return { ok: false, error: permCheck.reason ?? "Reviewer lacks academic_review capability for this student's department", state };
  }

  const reviewerMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normReviewer && m.organizationId === institutionId
  );
  const reviewerName = reviewerMem?.userName || normReviewer;

  const reviewRecord: InstitutionalReviewRecord = {
    id: `rev-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    institutionId,
    studentEmail: normStudent,
    period: period.trim(),
    recordVersion,
    decision,
    remarks: remarks.trim(),
    reviewerEmail: normReviewer,
    reviewerName,
    reviewedAt: nowIso(),
  };

  return {
    ok: true,
    value: reviewRecord,
    state: {
      ...state,
      institutionalReviews: [reviewRecord, ...(state.institutionalReviews ?? [])],
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: reviewerEmail,
          action: "SUBMIT_INSTITUTIONAL_REVIEW",
          details: {
            reviewId: reviewRecord.id,
            institutionId,
            studentEmail: normStudent,
            period,
            recordVersion,
            decision,
          },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function removeInstitutionStaff(
  actorEmail: string,
  orgId: string,
  targetEmail: string,
  reason: string,
  state: AccountContractState
): ContractResult {
  const normTarget = normalizeEmail(targetEmail);
  const targetMem = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normTarget && m.organizationId === orgId && m.active
  );
  if (!targetMem) {
    return { ok: false, error: "Target membership not found or already inactive", state };
  }

  const primaryRole = targetMem.roles[0] || "reviewer";
  const canManage = canManageRole(actorEmail, orgId, normTarget, primaryRole, { department: targetMem.department }, state);
  if (!canManage.allowed) {
    return { ok: false, error: canManage.reason ?? "Permission denied to remove this staff member", state };
  }

  const updatedMemberships = state.memberships.map((m) =>
    m.id === targetMem.id ? { ...m, active: false } : m
  );

  return {
    ok: true,
    state: {
      ...state,
      memberships: updatedMemberships,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "REMOVE_INSTITUTION_STAFF",
          details: { orgId, targetEmail: normTarget, role: primaryRole, reason },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function postInstitutionAnnouncement(
  actorEmail: string,
  orgId: string,
  title: string,
  body: string,
  targetDepartment: string | undefined,
  state: AccountContractState
): ContractResult {
  const permCheck = checkPermission(
    actorEmail,
    orgId,
    "announcement_publish",
    { department: targetDepartment },
    state
  );
  if (!permCheck.allowed) {
    return { ok: false, error: permCheck.reason ?? "Permission denied to publish announcements", state };
  }

  const announcement: InstitutionAnnouncement = {
    id: `ann-${Date.now()}`,
    institutionId: orgId,
    title: title.trim(),
    body: body.trim(),
    authorEmail: actorEmail,
    targetDepartment,
    publishedAt: nowIso(),
  };

  const existingAnnouncements = state.announcements ?? [];

  return {
    ok: true,
    state: {
      ...state,
      announcements: [announcement, ...existingAnnouncements],
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "POST_ANNOUNCEMENT",
          details: { orgId, title, targetDepartment },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function recordInstitutionVisit(
  actorEmail: string,
  orgId: string,
  visit: {
    studentEmail: string;
    officerName: string;
    visitDate: string;
    establishmentName: string;
    branchAddress?: string;
    observations: string;
    recommendations?: string;
  },
  state: AccountContractState
): ContractResult {
  const entCheck = checkInstitutionEntitlementAccess(actorEmail, orgId, "academic_review", state);
  if (!entCheck.allowed) {
    return { ok: false, error: entCheck.reason ?? "Institution entitlement has lapsed", state };
  }

  const permCheck = checkPermission(actorEmail, orgId, "visiting_officer", {}, state);
  if (!permCheck.allowed) {
    return { ok: false, error: permCheck.reason ?? "Only assigned visiting officers can record institutional visits", state };
  }

  const record: InstitutionVisitRecord = {
    id: `visit-${Date.now()}`,
    institutionId: orgId,
    studentEmail: normalizeEmail(visit.studentEmail),
    officerEmail: normalizeEmail(actorEmail),
    officerName: visit.officerName.trim(),
    visitDate: visit.visitDate,
    establishmentName: visit.establishmentName.trim(),
    branchAddress: visit.branchAddress?.trim(),
    observations: visit.observations.trim(),
    recommendations: visit.recommendations?.trim(),
    signedAt: nowIso(),
  };

  const existingVisits = state.visitingRecords ?? [];

  return {
    ok: true,
    state: {
      ...state,
      visitingRecords: [record, ...existingVisits],
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "RECORD_INSTITUTION_VISIT",
          details: { orgId, studentEmail: record.studentEmail, visitDate: record.visitDate },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function draftInstitutionTemplate(
  actorEmail: string,
  orgId: string,
  layout: Record<string, unknown>,
  state: AccountContractState
): ContractResult {
  const permCheck = checkPermission(actorEmail, orgId, "template_edit", {}, state);
  if (!permCheck.allowed) {
    return { ok: false, error: permCheck.reason ?? "Permission denied to edit templates", state };
  }

  const existing = state.templates.find(
    (t) => t.institutionId === orgId && (t.status === "draft" || t.status === "draft_ready" || t.status === "source_uploaded")
  );
  let updatedTemplates: InstitutionTemplate[];
  if (existing) {
    updatedTemplates = state.templates.map((t) =>
      t.id === existing.id ? { ...t, layout } : t
    );
  } else {
    const org = state.organizations.find((o) => o.id === orgId);
    const newTemplate: InstitutionTemplate = {
      id: `tmpl-draft-${Date.now()}`,
      institutionId: orgId,
      name: (layout as any)?.title || `${org?.name || orgId} Logbook Template`,
      version: state.templates.filter((t) => t.institutionId === orgId).length + 1,
      schemaVersion: 1,
      rendererKey: "caritas-renderer",
      status: "draft",
      approvalStatus: "draft",
      branding: {
        institutionName: org?.name || orgId,
      },
      sections: [],
      supportedPaper: ["A4"],
      layout,
    };
    updatedTemplates = [...state.templates, newTemplate];
  }

  return {
    ok: true,
    state: {
      ...state,
      templates: updatedTemplates,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "DRAFT_TEMPLATE",
          details: { orgId },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function publishInstitutionTemplate(
  actorEmail: string,
  orgId: string,
  templateId: string,
  state: AccountContractState
): ContractResult {
  const normActor = normalizeEmail(actorEmail);
  const isPlatformAdmin =
    normActor === "admin@siwit.test" ||
    state.memberships.some(
      (m) => normalizeEmail(m.userEmail) === normActor && m.roles.includes("platform_admin") && m.active
    );

  let approvalStatus: TemplateApprovalStatus = "school_approved";

  if (isPlatformAdmin) {
    approvalStatus = "platform_published";
  } else {
    const entCheck = checkInstitutionEntitlementAccess(actorEmail, orgId, "academic_review", state);
    if (!entCheck.allowed) {
      return { ok: false, error: entCheck.reason ?? "Institution entitlement has lapsed", state };
    }

    const permCheck = checkPermission(actorEmail, orgId, "template_publish", {}, state);
    if (!permCheck.allowed) {
      return { ok: false, error: permCheck.reason ?? "Publishing templates is restricted to the Institution Owner", state };
    }
    approvalStatus = "school_approved";
  }

  const template = state.templates.find(
    (t) => t.id === templateId && (t.institutionId === orgId || t.institutionId === "*")
  );
  if (!template) {
    return { ok: false, error: "Template not found", state };
  }

  if (template.status === "source_uploaded" || template.status === "renderer_not_implemented" || !template.rendererKey) {
    return {
      ok: false,
      error: "Cannot publish template: template must have a registered renderer connected (status must be draft_ready)",
      state,
    };
  }

  const updatedTemplates = state.templates.map((t) =>
    t.id === templateId
      ? {
          ...t,
          status: "published" as const,
          approvalStatus,
          publisherEmail: actorEmail,
          publishedAt: nowIso(),
        }
      : t
  );

  return {
    ok: true,
    state: {
      ...state,
      templates: updatedTemplates,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "PUBLISH_TEMPLATE",
          details: { orgId, templateId, approvalStatus },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function uploadTemplateReference(
  actorEmail: string,
  orgId: string,
  fileInfo: { fileName: string; fileSize: number; notes?: string },
  state: AccountContractState
): ContractResult {
  const normActor = normalizeEmail(actorEmail);
  const isPlatformAdmin =
    normActor === "admin@siwit.test" ||
    state.memberships.some(
      (m) => normalizeEmail(m.userEmail) === normActor && m.roles.includes("platform_admin") && m.active
    );

  const org = state.organizations.find((o) => o.id === orgId);
  if (!org || org.type !== "institution") {
    return { ok: false, error: "Institution not found", state };
  }

  if (!isPlatformAdmin) {
    const entCheck = checkInstitutionEntitlementAccess(actorEmail, orgId, "academic_review", state);
    if (!entCheck.allowed) {
      return { ok: false, error: entCheck.reason ?? "Institution entitlement has lapsed", state };
    }

    const permCheck = checkPermission(actorEmail, orgId, "template_edit", {}, state);
    if (!permCheck.allowed) {
      return { ok: false, error: permCheck.reason ?? "Permission denied to upload template source", state };
    }
  }

  if (!fileInfo || !fileInfo.fileName) {
    return { ok: false, error: "Source file name is required", state };
  }

  const validExts = [".pdf", ".png", ".jpg", ".jpeg"];
  const lowerName = fileInfo.fileName.toLowerCase();
  const hasValidExt = validExts.some((ext) => lowerName.endsWith(ext));
  if (!hasValidExt) {
    return { ok: false, error: "Invalid file format. Only PDF and image files are supported.", state };
  }

  const MAX_SIZE = 50 * 1024 * 1024; // 50MB
  if (fileInfo.fileSize <= 0 || fileInfo.fileSize > MAX_SIZE) {
    return { ok: false, error: "File size exceeds 50MB limit or is empty.", state };
  }

  const orgTemplates = state.templates.filter((t) => t.institutionId === orgId);
  const nextVersion = orgTemplates.length + 1;
  const draftId = `tmpl-${orgId}-v${nextVersion}-source-${Date.now()}`;

  const newDraft: InstitutionTemplate = {
    id: draftId,
    institutionId: orgId,
    name: `${org.name} Official Logbook Draft`,
    version: nextVersion,
    schemaVersion: 1,
    rendererKey: "",
    status: "source_uploaded",
    approvalStatus: "draft",
    branding: {
      institutionName: org.name,
    },
    sections: [],
    supportedPaper: ["A4"],
    sourceReference: {
      fileName: fileInfo.fileName,
      fileSize: fileInfo.fileSize,
      uploadedAt: nowIso(),
      uploadedBy: actorEmail,
      notes: fileInfo.notes,
    },
    notes: fileInfo.notes,
  };

  return {
    ok: true,
    value: newDraft,
    state: {
      ...state,
      templates: [...state.templates, newDraft],
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "UPLOAD_TEMPLATE_SOURCE",
          details: { orgId, templateId: draftId, fileName: fileInfo.fileName, fileSize: fileInfo.fileSize },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function registerTemplateRendererToDraft(
  actorEmail: string,
  orgId: string,
  templateId: string,
  rendererKey: string,
  state: AccountContractState
): ContractResult {
  const normActor = normalizeEmail(actorEmail);
  const isPlatformAdmin =
    normActor === "admin@siwit.test" ||
    state.memberships.some(
      (m) => normalizeEmail(m.userEmail) === normActor && m.roles.includes("platform_admin") && m.active
    );

  if (!isPlatformAdmin) {
    const entCheck = checkInstitutionEntitlementAccess(actorEmail, orgId, "academic_review", state);
    if (!entCheck.allowed) {
      return { ok: false, error: entCheck.reason ?? "Institution entitlement has lapsed", state };
    }

    const permCheck = checkPermission(actorEmail, orgId, "template_edit", {}, state);
    if (!permCheck.allowed) {
      return { ok: false, error: permCheck.reason ?? "Permission denied to edit templates", state };
    }
  }

  const template = state.templates.find(
    (t) => t.id === templateId && (t.institutionId === orgId || t.institutionId === "*")
  );
  if (!template) {
    return { ok: false, error: "Template not found", state };
  }

  if (!rendererKey || !rendererKey.trim()) {
    return { ok: false, error: "A valid rendererKey is required", state };
  }

  const updatedTemplates = state.templates.map((t) =>
    t.id === templateId
      ? {
          ...t,
          rendererKey: rendererKey.trim(),
          status: "draft_ready" as const,
        }
      : t
  );

  return {
    ok: true,
    state: {
      ...state,
      templates: updatedTemplates,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "REGISTER_TEMPLATE_RENDERER",
          details: { orgId, templateId, rendererKey: rendererKey.trim() },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function assignInstitutionTemplate(
  actorEmail: string,
  orgId: string,
  templateId: string,
  state: AccountContractState
): ContractResult {
  const normActor = normalizeEmail(actorEmail);
  const isPlatformAdmin =
    normActor === "admin@siwit.test" ||
    state.memberships.some(
      (m) => normalizeEmail(m.userEmail) === normActor && m.roles.includes("platform_admin") && m.active
    );

  const org = state.organizations.find((o) => o.id === orgId);
  if (!org || org.type !== "institution") {
    return { ok: false, error: "Institution not found", state };
  }

  if (!isPlatformAdmin) {
    const entCheck = checkInstitutionEntitlementAccess(actorEmail, orgId, "academic_review", state);
    if (!entCheck.allowed) {
      return { ok: false, error: entCheck.reason ?? "Institution entitlement has lapsed", state };
    }

    const permCheck = checkPermission(actorEmail, orgId, "template_publish", {}, state);
    if (!permCheck.allowed) {
      return { ok: false, error: permCheck.reason ?? "Assigning templates is restricted to the Institution Owner or Platform Admin", state };
    }
  }

  const template = state.templates.find((t) => t.id === templateId);
  if (!template) {
    return { ok: false, error: "Template not found", state };
  }

  if (template.status !== "published") {
    return { ok: false, error: "Cannot assign an unpublished template", state };
  }

  if (template.institutionId !== orgId && template.institutionId !== "*") {
    return { ok: false, error: "Cannot assign another institution's custom template", state };
  }

  const updatedOrgs = state.organizations.map((o) =>
    o.id === orgId ? { ...o, assignedTemplateId: templateId } : o
  );

  return {
    ok: true,
    state: {
      ...state,
      organizations: updatedOrgs,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "ASSIGN_INSTITUTION_TEMPLATE",
          details: { orgId, templateId },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function migrateStudentTemplate(
  actorEmail: string,
  orgId: string,
  studentEmail: string,
  newTemplateId: string,
  reason: string,
  state: AccountContractState
): ContractResult {
  const normActor = normalizeEmail(actorEmail);
  const normStudent = normalizeEmail(studentEmail);
  const isPlatformAdmin =
    normActor === "admin@siwit.test" ||
    state.memberships.some(
      (m) => normalizeEmail(m.userEmail) === normActor && m.roles.includes("platform_admin") && m.active
    );

  if (!isPlatformAdmin) {
    const entCheck = checkInstitutionEntitlementAccess(actorEmail, orgId, "academic_review", state);
    if (!entCheck.allowed) {
      return { ok: false, error: entCheck.reason ?? "Institution entitlement has lapsed", state };
    }

    const permCheck = checkPermission(actorEmail, orgId, "roster_management", {}, state);
    const ownerCheck = checkPermission(actorEmail, orgId, "template_publish", {}, state);
    if (!permCheck.allowed && !ownerCheck.allowed) {
      return { ok: false, error: "Permission denied to migrate student template", state };
    }
  }

  const rosterRecord = state.rosterRecords.find(
    (r) => normalizeEmail(r.email) === normStudent && r.institutionId === orgId
  );
  if (!rosterRecord) {
    return { ok: false, error: "Student not found in this institution", state };
  }

  const newTemplate = state.templates.find((t) => t.id === newTemplateId);
  if (!newTemplate) {
    return { ok: false, error: "New template not found", state };
  }

  if (newTemplate.status !== "published") {
    return { ok: false, error: "Target template must be published", state };
  }

  if (newTemplate.institutionId !== orgId && newTemplate.institutionId !== "*") {
    return { ok: false, error: "Cannot migrate student to another institution's custom template", state };
  }

  const hasSignatures = state.signOffs.some((s) => normalizeEmail(s.studentEmail) === normStudent);
  if (hasSignatures) {
    return { ok: false, error: "Cannot migrate template: student logbook has already been signed or completed", state };
  }

  const oldTemplateId = rosterRecord.pinnedTemplateId || state.organizations.find((o) => o.id === orgId)?.assignedTemplateId || "tmpl-siwit-standard-v1";

  const updatedRoster = state.rosterRecords.map((r) =>
    normalizeEmail(r.email) === normStudent && r.institutionId === orgId
      ? { ...r, pinnedTemplateId: newTemplateId, pinnedTemplateVersion: newTemplate.version }
      : r
  );

  const updatedPlacements = state.placements.map((p) =>
    normalizeEmail(p.studentEmail) === normStudent
      ? { ...p, pinnedTemplateId: newTemplateId, pinnedTemplateVersion: newTemplate.version }
      : p
  );

  return {
    ok: true,
    state: {
      ...state,
      rosterRecords: updatedRoster,
      placements: updatedPlacements,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "MIGRATE_STUDENT_TEMPLATE",
          details: { orgId, studentEmail: normStudent, oldTemplateId, newTemplateId, reason },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function retireInstitutionTemplate(
  actorEmail: string,
  orgId: string,
  templateId: string,
  state: AccountContractState
): ContractResult {
  const normActor = normalizeEmail(actorEmail);
  const isPlatformAdmin =
    normActor === "admin@siwit.test" ||
    state.memberships.some(
      (m) => normalizeEmail(m.userEmail) === normActor && m.roles.includes("platform_admin") && m.active
    );

  if (!isPlatformAdmin) {
    const entCheck = checkInstitutionEntitlementAccess(actorEmail, orgId, "academic_review", state);
    if (!entCheck.allowed) {
      return { ok: false, error: entCheck.reason ?? "Institution entitlement has lapsed", state };
    }

    const permCheck = checkPermission(actorEmail, orgId, "template_publish", {}, state);
    if (!permCheck.allowed) {
      return { ok: false, error: permCheck.reason ?? "Retiring templates is restricted to the Institution Owner or Platform Admin", state };
    }
  }

  const template = state.templates.find(
    (t) => t.id === templateId && (t.institutionId === orgId || t.institutionId === "*")
  );
  if (!template) {
    return { ok: false, error: "Template not found", state };
  }

  const updatedTemplates = state.templates.map((t) =>
    t.id === templateId
      ? {
          ...t,
          status: "retired" as const,
          retiredAt: nowIso(),
        }
      : t
  );

  return {
    ok: true,
    state: {
      ...state,
      templates: updatedTemplates,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "RETIRE_TEMPLATE",
          details: { orgId, templateId },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function recordTeamPayment(
  adminEmail: string,
  orgId: string,
  payment: {
    amount: number;
    paymentMethod: TeamPaymentRecord["paymentMethod"];
    receivedDate: string;
    receiptReference: string;
    accessPeriodDays?: number;
    notes?: string;
  },
  state: AccountContractState
): ContractResult {
  const normAdmin = normalizeEmail(adminEmail);
  const isAdmin =
    normAdmin === "admin@siwit.test" ||
    state.memberships.some(
      (m) => normalizeEmail(m.userEmail) === normAdmin && m.roles.includes("platform_admin") && m.active
    );
  if (!isAdmin) {
    return {
      ok: false,
      error: "Only authorized platform administrators can record team payments. School users cannot mark themselves paid.",
      state,
    };
  }

  const org = state.organizations.find((o) => o.id === orgId);
  if (!org || org.type !== "institution") {
    return { ok: false, error: "Institution not found", state };
  }

  if (typeof payment.amount !== "number" || payment.amount <= 0) {
    return { ok: false, error: "Payment amount must be a positive number", state };
  }

  const receiptRef = payment.receiptReference?.trim();
  if (!receiptRef) {
    return { ok: false, error: "Payment receipt reference is required", state };
  }

  // Safe against repeated submissions: reject if receiptReference already exists
  const isDuplicateReceipt = state.teamPayments?.some(
    (tp) => tp.receiptReference.trim().toLowerCase() === receiptRef.toLowerCase()
  );
  if (isDuplicateReceipt) {
    return {
      ok: false,
      error: `Payment receipt reference '${receiptRef}' has already been recorded. Repeated submissions are rejected.`,
      state,
    };
  }

  const existingEnt = state.entitlements.find((e) => e.institutionId === orgId);
  const now = Date.now();
  const periodDays = payment.accessPeriodDays ?? 365;
  const periodDurationMs = periodDays * 24 * 60 * 60 * 1000;

  // Early renewal calculation:
  // If existing entitlement has expiresAt in the future, the new period starts at existing.expiresAt, preserving all remaining paid time!
  let periodStartMs: number;
  if (existingEnt?.expiresAt && new Date(existingEnt.expiresAt).getTime() > now) {
    periodStartMs = new Date(existingEnt.expiresAt).getTime();
  } else {
    periodStartMs = now;
  }
  const periodEndMs = periodStartMs + periodDurationMs;

  const startedAt =
    existingEnt?.startedAt && new Date(existingEnt.expiresAt ?? 0).getTime() > now
      ? existingEnt.startedAt
      : new Date(periodStartMs).toISOString();
  const expiresAt = new Date(periodEndMs).toISOString();

  const paymentRecord: TeamPaymentRecord = {
    id: `tp-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    institutionId: orgId,
    amount: payment.amount,
    currency: "NGN",
    paymentMethod: payment.paymentMethod,
    receivedDate: payment.receivedDate,
    receiptReference: receiptRef,
    recordingAdminEmail: normAdmin,
    recordedAt: nowIso(),
    accessPeriodDays: periodDays,
    startsAt: new Date(periodStartMs).toISOString(),
    expiresAt,
    notes: payment.notes?.trim(),
  };

  const updatedEntitlement: InstitutionEntitlement = {
    institutionId: orgId,
    status: "active",
    startedAt,
    expiresAt,
    provider: "Team payment",
  };

  const updatedEntitlements = existingEnt
    ? state.entitlements.map((e) => (e.institutionId === orgId ? updatedEntitlement : e))
    : [...state.entitlements, updatedEntitlement];

  const updatedTeamPayments = [...(state.teamPayments ?? []), paymentRecord];

  return {
    ok: true,
    value: paymentRecord,
    state: {
      ...state,
      entitlements: updatedEntitlements,
      teamPayments: updatedTeamPayments,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: adminEmail,
          action: "RECORD_TEAM_PAYMENT",
          details: {
            paymentId: paymentRecord.id,
            orgId,
            amount: payment.amount,
            receiptReference: receiptRef,
            paymentMethod: payment.paymentMethod,
            accessPeriodDays: periodDays,
            startsAt: paymentRecord.startsAt,
            expiresAt,
          },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function renewInstitutionEntitlement(
  actorEmail: string,
  orgId: string,
  state: AccountContractState
): ContractResult {
  const permCheck = checkPermission(actorEmail, orgId, "billing_management", {}, state);
  if (!permCheck.allowed) {
    return { ok: false, error: permCheck.reason ?? "Permission denied to renew billing", state };
  }

  const entCheck = checkInstitutionEntitlementAccess(actorEmail, orgId, "billing_manage", state);
  if (!entCheck.allowed) {
    return { ok: false, error: entCheck.reason ?? "Permission denied to renew billing", state };
  }

  const existing = state.entitlements.find((e) => e.institutionId === orgId);
  const now = Date.now();
  const durationMs = 365 * 24 * 60 * 60 * 1000;

  // Early renewal calculation: preserve remaining paid time if existing.expiresAt > now
  let periodStartMs: number;
  if (existing?.expiresAt && new Date(existing.expiresAt).getTime() > now) {
    periodStartMs = new Date(existing.expiresAt).getTime();
  } else {
    periodStartMs = now;
  }
  const periodEndMs = periodStartMs + durationMs;

  const startedAt =
    existing?.startedAt && new Date(existing.expiresAt ?? 0).getTime() > now
      ? existing.startedAt
      : new Date(now).toISOString();
  const expiresAt = new Date(periodEndMs).toISOString();

  let updatedEntitlements: InstitutionEntitlement[];
  if (existing) {
    updatedEntitlements = state.entitlements.map((e) =>
      e.institutionId === orgId
        ? {
            ...e,
            status: "active" as const,
            startedAt,
            expiresAt,
            provider: e.provider || "OPay simulation",
          }
        : e
    );
  } else {
    updatedEntitlements = [
      ...state.entitlements,
      {
        institutionId: orgId,
        status: "active" as const,
        startedAt,
        expiresAt,
        provider: "OPay simulation",
      },
    ];
  }

  return {
    ok: true,
    state: {
      ...state,
      entitlements: updatedEntitlements,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "RENEW_INSTITUTION_ENTITLEMENT",
          details: { orgId, renewedUntil: expiresAt },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function changeStudentTrainingCenter(
  studentEmail: string,
  state: AccountContractState
): ContractResult {
  const normStudent = normalizeEmail(studentEmail);
  const activePlacement = state.placements.find(
    (p) => normalizeEmail(p.studentEmail) === normStudent && (p.status === "active" || p.status === "accepted" || p.status === "desired")
  );

  // Close active supervisor assignments
  const updatedAssignments = state.supervisorAssignments.map((a) =>
    normalizeEmail(a.studentEmail) === normStudent && (a.status === "accepted" || a.status === "pending")
      ? { ...a, status: "closed" as const, closedAt: nowIso(), closedReason: "Student requested training center change" }
      : a
  );

  // Set placement status to declined or closed; previous daily entries and signatures are preserved untouched!
  const updatedPlacements = state.placements.map((p) =>
    normalizeEmail(p.studentEmail) === normStudent && (p.status === "active" || p.status === "accepted" || p.status === "desired")
      ? { ...p, status: "declined" as const }
      : p
  );

  return {
    ok: true,
    state: {
      ...state,
      supervisorAssignments: updatedAssignments,
      placements: updatedPlacements,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail: studentEmail,
          action: "CHANGE_TRAINING_CENTER",
          details: { studentEmail: normStudent, previousPlacementId: activePlacement?.id },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

export function addInstitutionDepartment(
  actorEmail: string,
  orgId: string,
  departmentName: string,
  state: AccountContractState
): ContractResult {
  const org = state.organizations.find((o) => o.id === orgId);
  if (!org || org.type !== "institution") {
    return { ok: false, error: "Institution not found", state };
  }

  if (normalizeEmail(org.ownerEmail) !== normalizeEmail(actorEmail)) {
    return { ok: false, error: "Only institution owner can add departments", state };
  }

  const dept = departmentName.trim();
  if (!dept) {
    return { ok: false, error: "Department name cannot be empty", state };
  }

  if (org.departments.some((d) => d.toLowerCase() === dept.toLowerCase())) {
    return { ok: false, error: "Department already exists in institution", state };
  }

  const updatedOrgs = state.organizations.map((o) =>
    o.id === orgId ? { ...o, departments: [...o.departments, dept] } : o
  );

  return {
    ok: true,
    state: {
      ...state,
      organizations: updatedOrgs,
      auditLogs: [
        {
          id: `audit-${Date.now()}`,
          actorEmail,
          action: "ADD_INSTITUTION_DEPARTMENT",
          details: { orgId, department: dept },
          timestamp: nowIso(),
        },
        ...state.auditLogs,
      ],
    },
  };
}

/**
 * Returns scoped queue counts and records for the authenticated user and organization.
 * Distinguishes local manager queues from aggregate owner escalations.
 */
export function getScopedQueues(actorEmail: string, orgId: string, state: AccountContractState) {
  const normActor = normalizeEmail(actorEmail);
  const org = state.organizations.find((o) => o.id === orgId);
  const membership = state.memberships.find(
    (m) => normalizeEmail(m.userEmail) === normActor && m.organizationId === orgId && m.active
  );

  const isOwner = org && normalizeEmail(org.ownerEmail) === normActor;
  const isAdmin = normActor === "admin@siwit.test";

  let scopeUnits: string[] = [];
  if (org && org.type === "business") {
    if (isOwner) {
      scopeUnits = org.units.map((u) => u.id);
    } else if (membership) {
      const unitGrants = membership.grants.map((g) => g.scope.unitId || g.scope.branchId).filter(Boolean) as string[];
      const expanded = new Set<string>();
      for (const u of unitGrants) {
        resolveDescendants(u, org.units).forEach((d) => expanded.add(d));
      }
      scopeUnits = Array.from(expanded);
    }
  }

  const pendingPlacements = state.placements.filter(
    (p) => p.businessId === orgId && p.status === "desired" && (isOwner || scopeUnits.includes(p.branchId))
  );

  const assignedStudents = state.supervisorAssignments.filter(
    (a) => a.businessId === orgId && (isOwner ? a.status === "accepted" : normalizeEmail(a.supervisorEmail) === normActor)
  );

  const pendingHandovers = state.handoverTasks.filter(
    (h) => h.businessId === orgId && h.status === "pending" && (isOwner || scopeUnits.includes(h.branchId))
  );

  const pendingReviews = state.dailyEntries.filter((e) => {
    if (e.status !== "submitted") return false;
    const assignment = state.supervisorAssignments.find(
      (a) => normalizeEmail(a.studentEmail) === normalizeEmail(e.studentEmail) && a.status === "accepted"
    );
    if (!assignment) return false;
    return isOwner ? true : normalizeEmail(assignment.supervisorEmail) === normActor;
  });

  const primaryRole: RolePreset = isOwner
    ? org?.type === "business" ? "business_owner" : "institution_owner"
    : membership?.roles[0] ?? (isAdmin ? "platform_admin" : "student");

  return {
    role: primaryRole,
    roleLabel: ROLE_LABELS[primaryRole] ?? "User",
    scopeUnits,
    pendingPlacements,
    assignedStudents,
    pendingHandovers,
    pendingReviews,
    escalationCount: isOwner ? pendingHandovers.length + pendingPlacements.length : 0,
  };
}

// ============================================================================
// SEED DATA INITIALIZER
// ============================================================================

export function initialAccountContractState(): AccountContractState {
  const adminMem: Membership = {
    id: "mem-admin",
    userEmail: "admin@siwit.test",
    userName: "Platform Verification Administrator",
    organizationId: "platform",
    organizationType: "institution",
    roles: ["platform_admin"],
    grants: [
      { id: "g-admin-1", capability: "verify_organization", scope: {}, grantedBy: "system", grantedAt: "2026-09-01T00:00:00Z" },
      { id: "g-admin-2", capability: "suspend_organization", scope: {}, grantedBy: "system", grantedAt: "2026-09-01T00:00:00Z" },
      { id: "g-admin-3", capability: "restore_organization", scope: {}, grantedBy: "system", grantedAt: "2026-09-01T00:00:00Z" },
      { id: "g-admin-4", capability: "audit_view", scope: {}, grantedBy: "system", grantedAt: "2026-09-01T00:00:00Z" },
    ],
    active: true,
    joinedAt: "2026-09-01T00:00:00Z",
  };

  const caritasUni: Organization = {
    id: "caritas-uni",
    name: "Palmgrove University",
    type: "institution",
    ownerEmail: "school@example.test",
    intendedOwnerEmail: "school@example.test",
    intendedOwnerName: "Prof. Kenneth Obi",
    officialContactEmail: "contact@palmgrove.example",
    ownerClaimed: true,
    ownerClaimedAt: "2026-09-02T10:00:00Z",
    verificationStatus: "verified",
    verificationHistory: [
      {
        adminEmail: "admin@siwit.test",
        decision: "verified",
        reason: "Formal institution participation record and appointed SIWES coordinator verified",
        evidence: "Senate appointment letter and official university contact corroboration",
        timestamp: "2026-09-02T10:00:00Z",
      },
    ],
    units: [],
    departments: ["Computer Engineering", "Computer Science"],
    published: true,
    assignedTemplateId: "tmpl-caritas-v1",
    metadata: {
      officialContactEmail: "contact@palmgrove.example",
      schoolDomain: "palmgrove.example",
      institutionAuthorityRecord: "Senate Appointment Ref CU/SEN/2026/01 — Director of SIWES",
      applicantAuthority: "Prof. Kenneth Obi (Dean of Engineering & SIWES Director)",
      intendedOwnerName: "Prof. Kenneth Obi",
      physicalAddress: "Amorji-Nike, P.M.B. 01839, Enugu, Enugu State",
      mapReference: "6.4901° N, 7.5583° E (Palmgrove main campus)",
      trainingActivities: ["Undergraduate Degree Programmes", "Engineering SIWES Directorate"],
    },
  };

  const lasuUni: Organization = {
    id: "lasu-uni",
    name: "Kola Hills University",
    type: "institution",
    ownerEmail: "lasu-owner@example.test",
    intendedOwnerEmail: "lasu-owner@example.test",
    intendedOwnerName: "Dr. Folashade Adeyemi",
    officialContactEmail: "siwes@kolahills.example",
    ownerClaimed: true,
    ownerClaimedAt: "2025-09-02T10:00:00Z",
    verificationStatus: "verified",
    verificationHistory: [
      {
        adminEmail: "admin@siwit.test",
        decision: "verified",
        reason: "Verified school pilot authority",
        evidence: "Dean appointment letter",
        timestamp: "2026-09-03T10:00:00Z",
      },
    ],
    units: [],
    departments: ["Computer Science"],
    published: true,
    metadata: {
      officialContactEmail: "siwes@kolahills.example",
      schoolDomain: "kolahills.example",
      institutionAuthorityRecord: "KHU/DAP/SIWES/2026/88 — Directorate of Academic Planning",
      applicantAuthority: "Dr. Folashade Adeyemi (SIWES Coordinator)",
      intendedOwnerName: "Dr. Folashade Adeyemi",
      physicalAddress: "Badagry Expressway, Ojo, Lagos State",
      mapReference: "6.4674° N, 3.1994° E (Kola Hills main campus)",
    },
  };

  const easternPoly: Organization = {
    id: "eastern-poly",
    name: "Eastern Polytechnic",
    type: "institution",
    ownerEmail: "eastern-owner@example.test",
    intendedOwnerEmail: "eastern-owner@example.test",
    intendedOwnerName: "Dr. Charles Nnamdi",
    officialContactEmail: "admin@easternpoly.edu.ng",
    ownerClaimed: false,
    verificationStatus: "pending",
    verificationHistory: [],
    units: [],
    departments: ["Electrical Engineering"],
    published: false,
    metadata: {
      officialContactEmail: "admin@easternpoly.edu.ng",
      schoolDomain: "easternpoly.edu.ng",
      institutionAuthorityRecord: "Rectorate SIWES Appointment Ref: EP/REC/SIWES/2026-09",
      applicantAuthority: "Dr. Charles Nnamdi (Director of Industrial Liaison)",
      intendedOwnerName: "Dr. Charles Nnamdi",
      physicalAddress: "Campus Way, Enugu Road, Eastern Polytechnic Campus",
      mapReference: "6.4474° N, 7.5118° E",
      trainingActivities: ["National Diploma in Electrical Engineering", "Higher National Diploma"],
    },
  };

  const apexTech: Organization = {
    id: "apex-tech",
    name: "Apex Institute of Technology",
    type: "institution",
    ownerEmail: "apex-owner@example.test",
    intendedOwnerEmail: "apex-owner@example.test",
    intendedOwnerName: "Prof. Adaora Okonkwo",
    officialContactEmail: "siwes@apextech.edu.ng",
    ownerClaimed: true,
    ownerClaimedAt: "2026-09-02T10:00:00Z",
    verificationStatus: "verified",
    verificationHistory: [
      {
        adminEmail: "admin@siwit.test",
        decision: "verified",
        reason: "Formal tertiary technology institute accredited charter verified",
        evidence: "Accreditation Certificate & gazetted senate appointment",
        timestamp: "2026-09-02T10:00:00Z",
      },
    ],
    units: [],
    departments: ["Software Engineering", "Artificial Intelligence"],
    published: true,
    assignedTemplateId: "tmpl-apex-tech-v1",
    metadata: {
      officialContactEmail: "siwes@apextech.edu.ng",
      schoolDomain: "apextech.edu.ng",
      institutionAuthorityRecord: "AIT/SEN/SIWES/2026/04",
      applicantAuthority: "Prof. Adaora Okonkwo (Director of Industry Liaisons)",
      intendedOwnerName: "Prof. Adaora Okonkwo",
      physicalAddress: "Km 12 Technology Corridor, Lekki-Epe Expressway, Lagos",
      mapReference: "6.4382° N, 3.5218° E (Apex Tech Innovation Hub)",
      trainingActivities: ["Software Engineering SIWES", "AI Systems Apprenticeship"],
    },
  };


  const lagoonUnits: BusinessUnit[] = [
    { id: "unit-lagos-dist", businessId: "lagoon-systems", name: "Lagos District", type: "district", parentId: null },
    { id: "unit-ikeja-loc", businessId: "lagoon-systems", name: "Ikeja Location", type: "location", parentId: "unit-lagos-dist" },
    { id: "branch-ikeja", businessId: "lagoon-systems", name: "Ikeja Branch", type: "branch", parentId: "unit-ikeja-loc", address: "Ikeja, Lagos", isTrainingSite: true },
    { id: "branch-marina", businessId: "lagoon-systems", name: "Marina Branch", type: "branch", parentId: "unit-lagos-dist", address: "Marina, Lagos", isTrainingSite: true },
    { id: "unit-abuja-dist", businessId: "lagoon-systems", name: "Abuja District", type: "district", parentId: null },
    { id: "unit-maitama-loc", businessId: "lagoon-systems", name: "Maitama Location", type: "location", parentId: "unit-abuja-dist" },
    { id: "branch-maitama", businessId: "lagoon-systems", name: "Maitama Branch", type: "branch", parentId: "unit-maitama-loc", address: "Maitama, Abuja", isTrainingSite: true },
  ];

  const lagoonSystems: Organization = {
    id: "lagoon-systems",
    name: "Lagoon Systems Lab",
    type: "business",
    ownerEmail: "business@example.test",
    verificationStatus: "verified",
    verificationHistory: [
      {
        adminEmail: "admin@siwit.test",
        decision: "verified",
        reason: "Verified CAC registration, corporate domain email, and physical Ikeja training site",
        evidence: "CAC Certificate RC-192837, physical inspection corroboration",
        timestamp: "2026-09-02T11:00:00Z",
      },
    ],
    units: lagoonUnits,
    departments: [],
    capacityLimit: 5,
    published: true,
    metadata: {
      cacNumber: "RC-192837",
      website: "https://lagoonsystems.ng",
      businessEmail: "info@lagoonsystems.ng",
      physicalAddress: "14 Commercial Avenue, Sabo Yaba / Allen Junction, Ikeja, Lagos",
      mapReference: "6.5956° N, 3.3533° E (Ikeja Central Training Facility)",
      trainingActivities: ["Full-Stack Web Engineering", "Embedded Systems", "Hardware Prototyping"],
      applicantAuthority: "Engr. Babatunde Adeleke (Chief Operating Officer)",
    },
  };

  const coalUnits: BusinessUnit[] = [
    { id: "branch-enugu", businessId: "coal-city", name: "Enugu Office", type: "branch", parentId: null, address: "Independence Layout, Enugu", isTrainingSite: true },
  ];

  const coalCity: Organization = {
    id: "coal-city",
    name: "Coal City Digital Studio",
    type: "business",
    ownerEmail: "coal-owner@example.test",
    verificationStatus: "verified",
    verificationHistory: [
      {
        adminEmail: "admin@siwit.test",
        decision: "verified",
        reason: "Verified business registration and physical studio training facilities",
        evidence: "BN Certificate and utility bill match",
        timestamp: "2026-09-04T12:00:00Z",
      },
    ],
    units: coalUnits,
    departments: [],
    capacityLimit: 3,
    published: true,
    metadata: {
      cacNumber: "BN-349018",
      organizationSize: "Small",
      trainingModel: "both",
      website: "https://coalcitystudio.ng",
      businessEmail: "studio@coalcitydigital.ng",
      physicalAddress: "Plot 8, Presidential Road, Independence Layout, Enugu",
      mapReference: "6.4521° N, 7.5103° E (Enugu Tech Hub)",
      trainingActivities: ["UI/UX Product Design", "Mobile App Development", "Media Systems"],
      applicantAuthority: "Chidinma Nwosu (Creative Director & Founder)",
    },
  };

  const sahelData: Organization = {
    id: "sahel-data",
    name: "Sahel Data Works",
    type: "business",
    ownerEmail: "sahel-owner@example.test",
    verificationStatus: "pending",
    verificationHistory: [],
    units: [],
    departments: [],
    published: false,
    metadata: {
      cacNumber: "RC-891044",
      website: "https://saheldataworks.ng",
      businessEmail: "contact@saheldataworks.ng",
      physicalAddress: "Suite 401, Northern Technology Park, Kano Central, Kano State",
      mapReference: "12.0022° N, 8.5920° E (Kano Municipal Pin #NG-KAN-401)",
      trainingActivities: [
        "Data Pipeline Engineering",
        "Cloud Infrastructure Automation",
        "Applied Machine Learning Operations",
        "Sensor Stream Processing",
      ],
      applicantAuthority: "Musa Danladi (Managing Director) — Board Resolution ref SD/2026/02",
    },
  };

  const caritasMembers: Membership[] = [
    {
      id: "mem-caritas-owner",
      userEmail: "school@example.test",
      userName: "Institution Owner",
      organizationId: "caritas-uni",
      organizationType: "institution",
      roles: ["institution_owner"],
      grants: [
        { id: "g-co-1", capability: "staff_access_management", scope: {}, grantedBy: "system", grantedAt: "2026-09-02T10:00:00Z" },
        { id: "g-co-2", capability: "template_publish", scope: {}, grantedBy: "system", grantedAt: "2026-09-02T10:00:00Z" },
        { id: "g-co-3", capability: "billing_management", scope: {}, grantedBy: "system", grantedAt: "2026-09-02T10:00:00Z" },
        { id: "g-co-4", capability: "transfer_ownership", scope: {}, grantedBy: "system", grantedAt: "2026-09-02T10:00:00Z" },
      ],
      active: true,
      joinedAt: "2026-09-02T10:00:00Z",
    },
    {
      id: "mem-caritas-access-mgr",
      userEmail: "access-mgr@example.test",
      userName: "Engineering Staff Access Manager",
      organizationId: "caritas-uni",
      organizationType: "institution",
      roles: ["staff_access_manager"],
      grants: [
        {
          id: "g-cam-1",
          capability: "staff_access_management",
          scope: { department: "Computer Engineering" },
          grantedBy: "school@example.test",
          grantedAt: "2026-09-02T10:30:00Z",
        },
      ],
      active: true,
      joinedAt: "2026-09-02T10:30:00Z",
      department: "Computer Engineering",
    },
    {
      id: "mem-caritas-reviewer",
      userEmail: "reviewer@example.test",
      userName: "Academic Reviewer",
      organizationId: "caritas-uni",
      organizationType: "institution",
      roles: ["reviewer"],
      grants: [
        {
          id: "g-rev-1",
          capability: "academic_review",
          scope: { department: "Computer Engineering" },
          grantedBy: "school@example.test",
          grantedAt: "2026-09-02T11:00:00Z",
        },
      ],
      active: true,
      joinedAt: "2026-09-02T11:00:00Z",
      department: "Computer Engineering",
    },
    {
      id: "mem-caritas-roster",
      userEmail: "roster@example.test",
      userName: "Roster Manager",
      organizationId: "caritas-uni",
      organizationType: "institution",
      roles: ["roster_manager"],
      grants: [
        {
          id: "g-ros-1",
          capability: "roster_management",
          scope: { department: "Computer Engineering" },
          grantedBy: "school@example.test",
          grantedAt: "2026-09-02T11:00:00Z",
        },
      ],
      active: true,
      joinedAt: "2026-09-02T11:00:00Z",
      department: "Computer Engineering",
    },
    {
      id: "mem-caritas-billing",
      userEmail: "billing@example.test",
      userName: "Bursary Billing Manager",
      organizationId: "caritas-uni",
      organizationType: "institution",
      roles: ["billing_manager"],
      grants: [
        { id: "g-bil-1", capability: "billing_management", scope: {}, grantedBy: "school@example.test", grantedAt: "2026-09-02T11:00:00Z" },
      ],
      active: true,
      joinedAt: "2026-09-02T11:00:00Z",
    },
    {
      id: "mem-caritas-announcer",
      userEmail: "announcer@example.test",
      userName: "Announcement Publisher",
      organizationId: "caritas-uni",
      organizationType: "institution",
      roles: ["announcement_publisher"],
      grants: [
        { id: "g-ann-1", capability: "announcement_publish", scope: {}, grantedBy: "school@example.test", grantedAt: "2026-09-02T11:00:00Z" },
      ],
      active: true,
      joinedAt: "2026-09-02T11:00:00Z",
    },
    {
      id: "mem-caritas-editor",
      userEmail: "editor@example.test",
      userName: "Template Editor",
      organizationId: "caritas-uni",
      organizationType: "institution",
      roles: ["template_editor"],
      grants: [
        { id: "g-edt-1", capability: "template_edit", scope: {}, grantedBy: "school@example.test", grantedAt: "2026-09-02T11:00:00Z" },
      ],
      active: true,
      joinedAt: "2026-09-02T11:00:00Z",
    },
    {
      id: "mem-caritas-visit",
      userEmail: "visit@example.test",
      userName: "Visiting SIWES Officer",
      organizationId: "caritas-uni",
      organizationType: "institution",
      roles: ["visiting_officer"],
      grants: [
        { id: "g-vis-1", capability: "visiting_officer", scope: {}, grantedBy: "school@example.test", grantedAt: "2026-09-02T11:00:00Z" },
      ],
      active: true,
      joinedAt: "2026-09-02T11:00:00Z",
    },
  ];

  const lasuMembers: Membership[] = [
    {
      id: "mem-lasu-owner",
      userEmail: "lasu-owner@example.test",
      userName: "Kola Hills Institution Owner",
      organizationId: "lasu-uni",
      organizationType: "institution",
      roles: ["institution_owner"],
      grants: [
        { id: "g-lo-1", capability: "staff_access_management", scope: {}, grantedBy: "system", grantedAt: "2025-09-02T10:00:00Z" },
        { id: "g-lo-2", capability: "template_publish", scope: {}, grantedBy: "system", grantedAt: "2025-09-02T10:00:00Z" },
        { id: "g-lo-3", capability: "billing_management", scope: {}, grantedBy: "system", grantedAt: "2025-09-02T10:00:00Z" },
        { id: "g-lo-4", capability: "transfer_ownership", scope: {}, grantedBy: "system", grantedAt: "2025-09-02T10:00:00Z" },
        { id: "g-lo-5", capability: "roster_management", scope: {}, grantedBy: "system", grantedAt: "2025-09-02T10:00:00Z" },
      ],
      active: true,
      joinedAt: "2025-09-02T10:00:00Z",
    },
  ];

  const apexMembers: Membership[] = [
    {
      id: "mem-apex-owner",
      userEmail: "apex-owner@example.test",
      userName: "Prof. Adaora Okonkwo",
      organizationId: "apex-tech",
      organizationType: "institution",
      roles: ["institution_owner"],
      grants: [
        { id: "g-ao-1", capability: "staff_access_management", scope: {}, grantedBy: "system", grantedAt: "2026-09-02T10:00:00Z" },
        { id: "g-ao-2", capability: "template_publish", scope: {}, grantedBy: "system", grantedAt: "2026-09-02T10:00:00Z" },
        { id: "g-ao-3", capability: "billing_management", scope: {}, grantedBy: "system", grantedAt: "2026-09-02T10:00:00Z" },
        { id: "g-ao-4", capability: "transfer_ownership", scope: {}, grantedBy: "system", grantedAt: "2026-09-02T10:00:00Z" },
      ],
      active: true,
      joinedAt: "2026-09-02T10:00:00Z",
    },
    {
      id: "mem-chidi",
      userEmail: "chidi@apextech.test",
      userName: "Chidi Nnamdi",
      organizationId: "apex-tech",
      organizationType: "institution",
      roles: ["student"],
      grants: [
        {
          id: "g-chidi-1",
          capability: "submit_work",
          scope: { institutionId: "apex-tech", studentId: "chidi@apextech.test" },
          grantedBy: "system",
          grantedAt: "2026-09-05T10:00:00Z",
        },
      ],
      active: true,
      joinedAt: "2026-09-05T10:00:00Z",
      department: "Software Engineering",
    },
  ];

  const lagoonMembers: Membership[] = [
    {
      id: "mem-lagoon-owner",
      userEmail: "business@example.test",
      userName: "Business Owner",
      organizationId: "lagoon-systems",
      organizationType: "business",
      roles: ["business_owner"],
      grants: [
        { id: "g-bo-1", capability: "manage_units", scope: {}, grantedBy: "system", grantedAt: "2026-09-02T11:00:00Z" },
        {
          id: "g-bo-2",
          capability: "delegate_managers",
          scope: {},
          grantedBy: "system",
          grantedAt: "2026-09-02T11:00:00Z",
          allowedSubordinateRoles: ["district_access_manager", "location_access_manager", "branch_access_manager"],
        },
        { id: "g-bo-3", capability: "manage_staff", scope: {}, grantedBy: "system", grantedAt: "2026-09-02T11:00:00Z" },
        { id: "g-bo-4", capability: "grant_supervisor", scope: {}, grantedBy: "system", grantedAt: "2026-09-02T11:00:00Z" },
        { id: "g-bo-5", capability: "remove_supervisor", scope: {}, grantedBy: "system", grantedAt: "2026-09-02T11:00:00Z" },
        { id: "g-bo-6", capability: "intake", scope: {}, grantedBy: "system", grantedAt: "2026-09-02T11:00:00Z" },
        { id: "g-bo-7", capability: "assignment", scope: {}, grantedBy: "system", grantedAt: "2026-09-02T11:00:00Z" },
        { id: "g-bo-8", capability: "transfer_ownership", scope: {}, grantedBy: "system", grantedAt: "2026-09-02T11:00:00Z" },
      ],
      active: true,
      joinedAt: "2026-09-02T11:00:00Z",
    },
    {
      id: "mem-lagoon-district-mgr",
      userEmail: "district-mgr@example.test",
      userName: "Lagos District Access Manager",
      organizationId: "lagoon-systems",
      organizationType: "business",
      roles: ["district_access_manager"],
      grants: [
        {
          id: "g-ldm-1",
          capability: "manage_staff",
          scope: { unitId: "unit-lagos-dist", includeDescendants: true },
          grantedBy: "business@example.test",
          grantedAt: "2026-09-02T12:00:00Z",
        },
        {
          id: "g-ldm-2",
          capability: "grant_supervisor",
          scope: { unitId: "unit-lagos-dist", includeDescendants: true },
          grantedBy: "business@example.test",
          grantedAt: "2026-09-02T12:00:00Z",
        },
        {
          id: "g-ldm-3",
          capability: "remove_supervisor",
          scope: { unitId: "unit-lagos-dist", includeDescendants: true },
          grantedBy: "business@example.test",
          grantedAt: "2026-09-02T12:00:00Z",
        },
        {
          id: "g-ldm-4",
          capability: "delegate_managers",
          scope: { unitId: "unit-lagos-dist", includeDescendants: true },
          grantedBy: "business@example.test",
          grantedAt: "2026-09-02T12:00:00Z",
          allowedSubordinateRoles: ["location_access_manager", "branch_access_manager"],
        },
      ],
      active: true,
      joinedAt: "2026-09-02T12:00:00Z",
      unitId: "unit-lagos-dist",
    },
    {
      id: "mem-lagoon-location-mgr",
      userEmail: "location-mgr@example.test",
      userName: "Ikeja Location Access Manager",
      organizationId: "lagoon-systems",
      organizationType: "business",
      roles: ["location_access_manager"],
      grants: [
        {
          id: "g-llm-1",
          capability: "manage_staff",
          scope: { unitId: "unit-ikeja-loc", includeDescendants: true },
          grantedBy: "district-mgr@example.test",
          grantedAt: "2026-09-02T13:00:00Z",
        },
        {
          id: "g-llm-2",
          capability: "grant_supervisor",
          scope: { unitId: "unit-ikeja-loc", includeDescendants: true },
          grantedBy: "district-mgr@example.test",
          grantedAt: "2026-09-02T13:00:00Z",
        },
        {
          id: "g-llm-3",
          capability: "remove_supervisor",
          scope: { unitId: "unit-ikeja-loc", includeDescendants: true },
          grantedBy: "district-mgr@example.test",
          grantedAt: "2026-09-02T13:00:00Z",
        },
      ],
      active: true,
      joinedAt: "2026-09-02T13:00:00Z",
      unitId: "unit-ikeja-loc",
    },
    {
      id: "mem-lagoon-branch-mgr",
      userEmail: "branch-mgr@example.test",
      userName: "Ikeja Branch Access Manager",
      organizationId: "lagoon-systems",
      organizationType: "business",
      roles: ["branch_access_manager"],
      grants: [
        {
          id: "g-lbm-1",
          capability: "manage_staff",
          scope: { unitId: "branch-ikeja", includeDescendants: false },
          grantedBy: "location-mgr@example.test",
          grantedAt: "2026-09-02T14:00:00Z",
        },
        {
          id: "g-lbm-2",
          capability: "grant_supervisor",
          scope: { unitId: "branch-ikeja", includeDescendants: false },
          grantedBy: "location-mgr@example.test",
          grantedAt: "2026-09-02T14:00:00Z",
        },
        {
          id: "g-lbm-3",
          capability: "remove_supervisor",
          scope: { unitId: "branch-ikeja", includeDescendants: false },
          grantedBy: "location-mgr@example.test",
          grantedAt: "2026-09-02T14:00:00Z",
        },
      ],
      active: true,
      joinedAt: "2026-09-02T14:00:00Z",
      unitId: "branch-ikeja",
    },
    {
      id: "mem-lagoon-supervisor",
      userEmail: "supervisor@example.test",
      userName: "Ikeja Workplace Supervisor",
      organizationId: "lagoon-systems",
      organizationType: "business",
      roles: ["workplace_supervisor"],
      grants: [
        {
          id: "g-lsup-1",
          capability: "sign_logbook",
          scope: { branchId: "branch-ikeja", unitId: "branch-ikeja", businessId: "lagoon-systems" },
          grantedBy: "branch-mgr@example.test",
          grantedAt: "2026-09-02T14:30:00Z",
        },
      ],
      active: true,
      joinedAt: "2026-09-02T14:30:00Z",
      unitId: "branch-ikeja",
    },
    {
      id: "mem-lagoon-ops",
      userEmail: "ops@example.test",
      userName: "Operations Staff",
      organizationId: "lagoon-systems",
      organizationType: "business",
      roles: ["operations_staff"],
      grants: [],
      active: true,
      joinedAt: "2026-09-02T14:30:00Z",
      unitId: "branch-ikeja",
    },
  ];

  const coalMembers: Membership[] = [
    {
      id: "mem-coal-owner",
      userEmail: "coal-owner@example.test",
      userName: "Chidinma Nwosu",
      organizationId: "coal-city",
      organizationType: "business",
      roles: ["business_owner"],
      grants: [
        { id: "g-cbo-1", capability: "manage_units", scope: {}, grantedBy: "system", grantedAt: "2026-09-04T12:00:00Z" },
        { id: "g-cbo-2", capability: "manage_staff", scope: {}, grantedBy: "system", grantedAt: "2026-09-04T12:00:00Z" },
        { id: "g-cbo-3", capability: "grant_supervisor", scope: {}, grantedBy: "system", grantedAt: "2026-09-04T12:00:00Z" },
        { id: "g-cbo-4", capability: "remove_supervisor", scope: {}, grantedBy: "system", grantedAt: "2026-09-04T12:00:00Z" },
        { id: "g-cbo-5", capability: "intake", scope: {}, grantedBy: "system", grantedAt: "2026-09-04T12:00:00Z" },
        { id: "g-cbo-6", capability: "assignment", scope: {}, grantedBy: "system", grantedAt: "2026-09-04T12:00:00Z" },
        { id: "g-cbo-7", capability: "transfer_ownership", scope: {}, grantedBy: "system", grantedAt: "2026-09-04T12:00:00Z" },
      ],
      active: true,
      joinedAt: "2026-09-04T12:00:00Z",
    },
    {
      id: "mem-coal-sup",
      userEmail: "enugu-sup@example.test",
      userName: "Enugu Supervisor",
      organizationId: "coal-city",
      organizationType: "business",
      roles: ["workplace_supervisor"],
      grants: [
        {
          id: "g-csup-1",
          capability: "sign_logbook",
          scope: { branchId: "branch-enugu", unitId: "branch-enugu", businessId: "coal-city" },
          grantedBy: "coal-owner@example.test",
          grantedAt: "2026-09-04T12:30:00Z",
        },
        { id: "g-csup-admission", capability: "accept_and_supervise", scope: { businessId: "coal-city", branchId: "branch-enugu", unitId: "branch-enugu" }, grantedBy: "coal-owner@example.test", grantedAt: "2026-09-04T12:30:00Z" },
      ],
      active: true,
      joinedAt: "2026-09-04T12:30:00Z",
      unitId: "branch-enugu",
    },
  ];

  const multiUserMemberships: Membership[] = [
    {
      id: "mem-ifeoma-caritas",
      userEmail: "ifeoma@example.test",
      userName: "Ifeoma Eze",
      organizationId: "caritas-uni",
      organizationType: "institution",
      roles: ["reviewer"],
      grants: [
        {
          id: "g-kris-caritas",
          capability: "academic_review",
          scope: { department: "Computer Engineering" },
          grantedBy: "school@example.test",
          grantedAt: "2026-09-05T09:00:00Z",
        },
      ],
      active: true,
      joinedAt: "2026-09-05T09:00:00Z",
      department: "Computer Engineering",
    },
    {
      id: "mem-ifeoma-lagoon",
      userEmail: "ifeoma-supervisor@example.test",
      userName: "Ifeoma Supervisor",
      organizationId: "lagoon-systems",
      organizationType: "business",
      roles: ["workplace_supervisor"],
      grants: [
        {
          id: "g-kris-lagoon",
          capability: "sign_logbook",
          scope: { branchId: "branch-ikeja", unitId: "branch-ikeja", businessId: "lagoon-systems" },
          grantedBy: "branch-mgr@example.test",
          grantedAt: "2026-09-05T09:30:00Z",
        },
      ],
      active: true,
      joinedAt: "2026-09-05T09:30:00Z",
      unitId: "branch-ikeja",
    },
  ];

  const studentsMemberships: Membership[] = [
    {
      id: "mem-amara",
      userEmail: "amara@example.test",
      userName: "Amara Okafor",
      organizationId: "caritas-uni",
      organizationType: "institution",
      roles: ["student"],
      grants: [
        {
          id: "g-amara-1",
          capability: "submit_work",
          scope: { institutionId: "caritas-uni", studentId: "amara@example.test" },
          grantedBy: "system",
          grantedAt: "2026-09-05T10:00:00Z",
        },
      ],
      active: true,
      joinedAt: "2026-09-05T10:00:00Z",
      department: "Computer Engineering",
    },
    {
      id: "mem-tobi",
      userEmail: "tobi@example.test",
      userName: "Tobi Eze",
      organizationId: "caritas-uni",
      organizationType: "institution",
      roles: ["student"],
      grants: [
        {
          id: "g-tobi-1",
          capability: "submit_work",
          scope: { institutionId: "caritas-uni", studentId: "tobi@example.test" },
          grantedBy: "system",
          grantedAt: "2026-09-05T10:00:00Z",
        },
      ],
      active: true,
      joinedAt: "2026-09-05T10:00:00Z",
      department: "Computer Science",
    },
    {
      id: "mem-zainab",
      userEmail: "zainab@example.test",
      userName: "Zainab Bello",
      organizationId: "eastern-poly",
      organizationType: "institution",
      roles: ["student"],
      grants: [
        {
          id: "g-zainab-1",
          capability: "submit_work",
          scope: { institutionId: "eastern-poly", studentId: "zainab@example.test" },
          grantedBy: "system",
          grantedAt: "2026-09-05T10:00:00Z",
        },
      ],
      active: true,
      joinedAt: "2026-09-05T10:00:00Z",
      department: "Electrical Engineering",
    },
  ];

  const rosterRecords: StudentRosterRecord[] = [
    {
      id: "roster-caritas-001",
      fullName: "Amara Okafor",
      email: "amara@example.test",
      matricNumber: "PGU/CE/2026/001",
      department: "Computer Engineering",
      course: "Computer Engineering",
      session: "2025/2026",
      institutionId: "caritas-uni",
      status: "claimed",
      invitationStatus: "claimed",
      claimedByUserId: "amara@example.test",
      claimedAt: "2026-09-05T10:00:00Z",
      pinnedTemplateId: "tmpl-caritas-v1",
      pinnedTemplateVersion: 1,
      corrections: [],
    },
    {
      id: "roster-caritas-002",
      fullName: "Tobi Eze",
      email: "tobi@example.test",
      matricNumber: "PGU/CS/2026/002",
      department: "Computer Science",
      course: "Computer Science",
      session: "2025/2026",
      institutionId: "caritas-uni",
      status: "claimed",
      invitationStatus: "claimed",
      claimedByUserId: "tobi@example.test",
      claimedAt: "2026-09-05T10:00:00Z",
      corrections: [],
    },
    {
      id: "roster-eastern-003",
      fullName: "Zainab Bello",
      email: "zainab@example.test",
      matricNumber: "POLY/EE/2026/003",
      department: "Electrical Engineering",
      course: "Electrical Engineering",
      session: "2025/2026",
      institutionId: "eastern-poly",
      status: "eligible",
      invitationStatus: "sent",
      corrections: [],
    },
    {
      id: "roster-apex-001",
      fullName: "Chidi Nnamdi",
      email: "chidi@apextech.test",
      matricNumber: "AIT/SE/2026/042",
      department: "Software Engineering",
      course: "Software Engineering",
      session: "2025/2026",
      institutionId: "apex-tech",
      status: "claimed",
      invitationStatus: "claimed",
      claimedByUserId: "chidi@apextech.test",
      claimedAt: "2026-09-05T10:00:00Z",
      pinnedTemplateId: "tmpl-apex-tech-v1",
      pinnedTemplateVersion: 1,
      corrections: [],
    },
  ];

  const entitlements: InstitutionEntitlement[] = [
    {
      institutionId: "caritas-uni",
      status: "active",
      startedAt: "2026-09-01T00:00:00Z",
      expiresAt: "2027-09-01T00:00:00Z",
      provider: "OPay simulation",
    },
    {
      institutionId: "lasu-uni",
      status: "expired",
      startedAt: "2025-09-01T00:00:00Z",
      expiresAt: "2026-08-31T23:59:59Z",
      provider: "OPay simulation",
    },
    {
      institutionId: "apex-tech",
      status: "active",
      startedAt: "2026-09-01T00:00:00Z",
      expiresAt: "2027-09-01T00:00:00Z",
      provider: "OPay simulation",
    },
  ];

  const templates: InstitutionTemplate[] = [
    SIWIT_STANDARD_V1_TEMPLATE,
    CARITAS_V1_TEMPLATE,
    APEX_TECH_V1_TEMPLATE,
  ];

  const amaraPlacement: Placement = {
    id: "place-amara-ikeja",
    studentEmail: "amara@example.test",
    businessId: "lagoon-systems",
    branchId: "branch-ikeja",
    desiredDates: { start: "2026-09-07", end: "2026-12-07" },
    status: "active",
    requestedAt: "2026-09-05T11:00:00Z",
    decidedAt: "2026-09-05T12:00:00Z",
    decidedBy: "business@example.test",
    maxCapacity: 5,
    pinnedTemplateId: "tmpl-caritas-v1",
    pinnedTemplateVersion: 1,
  };

  const chidiPlacement: Placement = {
    id: "place-chidi-apex",
    studentEmail: "chidi@apextech.test",
    businessId: "lagoon-systems",
    branchId: "branch-ikeja",
    desiredDates: { start: "2026-09-07", end: "2026-12-07" },
    status: "active",
    requestedAt: "2026-09-05T11:00:00Z",
    decidedAt: "2026-09-05T12:00:00Z",
    decidedBy: "business@example.test",
    maxCapacity: 5,
    pinnedTemplateId: "tmpl-apex-tech-v1",
    pinnedTemplateVersion: 1,
  };

  const amaraAssignment: SupervisorAssignment = {
    id: "assign-amara-supervisor",
    supervisorEmail: "supervisor@example.test",
    studentEmail: "amara@example.test",
    businessId: "lagoon-systems",
    branchId: "branch-ikeja",
    periodStart: "2026-09-07",
    periodEnd: "2026-12-07",
    status: "accepted",
    assignedBy: "business@example.test",
    assignedAt: "2026-09-05T13:00:00Z",
    acceptedAt: "2026-09-05T14:00:00Z",
  };

  const sampleInvitations: Invitation[] = [
    {
      id: "inv-caritas-rev",
      organizationId: "caritas-uni",
      recipientEmail: "dr.okafor@palmgrove.example",
      inviterEmail: "school@example.test",
      role: "reviewer",
      capabilities: ["academic_review"],
      scope: { department: "Computer Engineering" },
      token: "tok-caritas-rev-7712",
      expiresAt: "2026-10-15T00:00:00Z",
      status: "pending",
    },
    {
      id: "inv-lagoon-ikeja",
      organizationId: "lagoon-systems",
      recipientEmail: "engr.bello@lagoonsystems.ng",
      inviterEmail: "business@example.test",
      role: "workplace_supervisor",
      capabilities: ["sign_logbook"],
      scope: { branchId: "branch-ikeja", unitId: "branch-ikeja", businessId: "lagoon-systems" },
      token: "tok-lagoon-sup-3301",
      expiresAt: "2026-10-12T00:00:00Z",
      status: "pending",
    },
    {
      id: "inv-sahel-ops",
      organizationId: "sahel-data",
      recipientEmail: "lead.analyst@saheldataworks.ng",
      inviterEmail: "sahel-owner@example.test",
      role: "operations_staff",
      capabilities: ["manage_staff"],
      scope: { businessId: "sahel-data" },
      token: "tok-sahel-ops-9912",
      expiresAt: "2026-09-25T00:00:00Z",
      status: "expired",
    },
    {
      id: "inv-lagoon-ops-demo",
      organizationId: "lagoon-systems",
      recipientEmail: "invited-staff@example.test",
      inviterEmail: "business@example.test",
      role: "operations_staff",
      capabilities: ["manage_staff"],
      scope: { unitId: "branch-ikeja" },
      token: "tok-lagoon-ops-5511",
      expiresAt: "2027-01-01T00:00:00Z",
      status: "pending",
    },
    {
      id: "inv-lagoon-rev-demo",
      organizationId: "lagoon-systems",
      recipientEmail: "revoked-invite@example.test",
      inviterEmail: "business@example.test",
      role: "workplace_supervisor",
      capabilities: ["grant_supervisor"],
      scope: { unitId: "branch-ikeja" },
      token: "tok-lagoon-rev-8822",
      expiresAt: "2027-01-01T00:00:00Z",
      status: "revoked",
    },
  ];

  const sampleAnnouncements: InstitutionAnnouncement[] = [
    {
      id: "ann-caritas-1",
      institutionId: "caritas-uni",
      title: "2026/2027 SIWES Orientation & Mandatory Logbook Guidelines",
      body: "All students deployed for the 2026/2027 industrial training exercise must submit their dated daily entries weekly. Ensure your workplace supervisor confirms dated attendance regularly.",
      authorEmail: "announcer@example.test",
      authorName: "Palmgrove SIWES Coordinator",
      publishedAt: "2026-09-04T09:00:00Z",
    },
    {
      id: "ann-caritas-2",
      institutionId: "caritas-uni",
      title: "Computer Engineering Mid-Term Supervisory Visit Schedule",
      body: "Institution supervisory visiting officers will conduct physical inspection visits to verified training centers in Lagos and Enugu starting next week. Ensure your logbook is kept up to date.",
      authorEmail: "visit@example.test",
      authorName: "Visiting SIWES Officer",
      targetDepartment: "Computer Engineering",
      publishedAt: "2026-09-10T10:00:00Z",
    },
  ];

  const sampleVisits: InstitutionVisitRecord[] = [
    {
      id: "visit-amara-1",
      institutionId: "caritas-uni",
      studentEmail: "amara@example.test",
      officerEmail: "visit@example.test",
      officerName: "Dr. K. Okonkwo",
      visitDate: "2026-09-11",
      establishmentName: "Lagoon Systems Lab",
      branchAddress: "Ikeja, Lagos",
      observations: "Student demonstrated proficient application of Linux environment setup and network diagnostic tools. Workplace supervisor confirmed steady attendance and high engagement.",
      recommendations: "Recommend exposure to cloud monitoring systems in subsequent weeks.",
      signedAt: "2026-09-11T16:00:00Z",
    },
  ];

  const sampleDailyEntries: DailyEntry[] = [
    {
      id: "entry-amara-2026-09-07",
      studentEmail: "amara@example.test",
      date: "2026-09-07",
      summary: "Attended company orientation, IT infrastructure safety protocols, and environment setup.",
      skills: "Linux, Git, Terminal",
      status: "approved",
      version: 1,
      reviewedBy: "supervisor@example.test",
      reviewedAt: "2026-09-11T16:30:00Z",
      feedback: "Good start on environment standards.",
      revisions: [],
    },
    {
      id: "entry-amara-2026-09-08",
      studentEmail: "amara@example.test",
      date: "2026-09-08",
      summary: "Configured local Docker containers and verified database migration scripts for staging environment.",
      skills: "Docker, PostgreSQL",
      status: "approved",
      version: 1,
      reviewedBy: "supervisor@example.test",
      reviewedAt: "2026-09-11T16:30:00Z",
      revisions: [],
    },
    {
      id: "entry-amara-2026-09-09",
      studentEmail: "amara@example.test",
      date: "2026-09-09",
      summary: "Investigated network latency monitoring metrics on Lagos regional gateway router.",
      skills: "Networking, Wireshark",
      status: "approved",
      version: 1,
      reviewedBy: "supervisor@example.test",
      reviewedAt: "2026-09-11T16:30:00Z",
      revisions: [],
    },
    {
      id: "entry-amara-2026-09-10",
      studentEmail: "amara@example.test",
      date: "2026-09-10",
      summary: "Drafted test plans for API authentication endpoints and reviewed OWASP access control guidelines.",
      skills: "Postman, REST APIs, Security",
      status: "approved",
      version: 1,
      reviewedBy: "supervisor@example.test",
      reviewedAt: "2026-09-11T16:30:00Z",
      revisions: [],
    },
    {
      id: "entry-amara-2026-09-11",
      studentEmail: "amara@example.test",
      date: "2026-09-11",
      summary: "Assisted senior engineer with server rack cabling and switch port mapping at Ikeja data room.",
      skills: "Structured Cabling, Hardware",
      status: "approved",
      version: 1,
      reviewedBy: "supervisor@example.test",
      reviewedAt: "2026-09-11T16:30:00Z",
      revisions: [],
    },
  ];

  const sampleAttendance: AttendanceClaim[] = [
    { id: "att-amara-1", studentEmail: "amara@example.test", businessId: "lagoon-systems", branchId: "branch-ikeja", date: "2026-09-07", status: "confirmed", confirmedBy: "supervisor@example.test", confirmedAt: "2026-09-07T17:00:00Z" },
    { id: "att-amara-2", studentEmail: "amara@example.test", businessId: "lagoon-systems", branchId: "branch-ikeja", date: "2026-09-08", status: "confirmed", confirmedBy: "supervisor@example.test", confirmedAt: "2026-09-08T17:00:00Z" },
    { id: "att-amara-3", studentEmail: "amara@example.test", businessId: "lagoon-systems", branchId: "branch-ikeja", date: "2026-09-09", status: "confirmed", confirmedBy: "supervisor@example.test", confirmedAt: "2026-09-09T17:00:00Z" },
    { id: "att-amara-4", studentEmail: "amara@example.test", businessId: "lagoon-systems", branchId: "branch-ikeja", date: "2026-09-10", status: "confirmed", confirmedBy: "supervisor@example.test", confirmedAt: "2026-09-10T17:00:00Z" },
    { id: "att-amara-5", studentEmail: "amara@example.test", businessId: "lagoon-systems", branchId: "branch-ikeja", date: "2026-09-11", status: "confirmed", confirmedBy: "supervisor@example.test", confirmedAt: "2026-09-11T17:00:00Z" },
  ];

  const sampleSignOffs: SignOff[] = [
    {
      id: "sign-amara-week1",
      signerEmail: "supervisor@example.test",
      signerName: "Ikeja Workplace Supervisor",
      role: "workplace_supervisor",
      signedAt: "2026-09-11T17:00:00Z",
      contentHash: "a9f82d1c",
      assignmentId: "assign-amara-supervisor",
      studentEmail: "amara@example.test",
      weekStart: "2026-09-07",
      remark: "Amara showed diligent application to hardware, docker environments, and company protocols in Week 1.",
    },
  ];

  return {
    organizations: [caritasUni, lasuUni, easternPoly, apexTech, lagoonSystems, coalCity, sahelData],
    memberships: [
      adminMem,
      ...caritasMembers,
      ...lasuMembers,
      ...apexMembers,
      ...lagoonMembers,
      ...coalMembers,
      ...multiUserMemberships,
      ...studentsMemberships,
    ],
    invitations: sampleInvitations,
    businessUnits: [...lagoonUnits, ...coalUnits],
    supervisorAssignments: [amaraAssignment],
    handoverTasks: [],
    attendanceClaims: sampleAttendance,
    dailyEntries: sampleDailyEntries,
    signOffs: sampleSignOffs,
    placements: [amaraPlacement, chidiPlacement],
    rosterRecords,
    templates,
    entitlements,
    teamPayments: [],
    institutionalReviews: [],
    announcements: sampleAnnouncements,
    visitingRecords: sampleVisits,
    auditLogs: [],
  };
}

let inMemoryState: AccountContractState | null = null;

function migrateAccountRoles(state: AccountContractState): AccountContractState {
  const roles = new Map<string, RolePreset>([["admin@siwit.test", "platform_admin"]]);
  for (const member of [...state.memberships].sort((a, b) => a.joinedAt.localeCompare(b.joinedAt))) {
    const email = normalizeEmail(member.userEmail);
    if (member.active && member.roles[0] && !roles.has(email)) roles.set(email, member.roles[0]);
  }

  let changed = false;
  const memberships = state.memberships.map((member) => {
    const role = member.roles[0];
    const active = member.active && !!role && roles.get(normalizeEmail(member.userEmail)) === role;
    if (active === member.active && member.roles.length <= 1) return member;
    changed = true;
    return {
      ...member,
      roles: member.roles.slice(0, 1),
      active,
      // Legacy grants were stored together without identifying their originating role.
      grants: member.roles.length > 1 ? [] : member.grants,
    };
  });
  return changed ? { ...state, memberships } : state;
}

export function loadContractState(): AccountContractState {
  if (typeof window === "undefined") {
    if (!inMemoryState) {
      inMemoryState = initialAccountContractState();
    }
    return inMemoryState;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY_CONTRACT);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.organizations) && Array.isArray(parsed.memberships)) {
        parsed.teamPayments = parsed.teamPayments ?? [];
        parsed.institutionalReviews = parsed.institutionalReviews ?? [];
        const migrated = migrateAccountRoles(parsed);
        if (migrated !== parsed) saveContractState(migrated);
        return migrated;
      }
    }
  } catch {
    // Local storage unavailable, fall back to memory
  }

  const initial = initialAccountContractState();
  inMemoryState = initial;
  return initial;
}

export function saveContractState(state: AccountContractState): void {
  inMemoryState = migrateAccountRoles(state);
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem(STORAGE_KEY_CONTRACT, JSON.stringify(inMemoryState));
    } catch {
      // Storage failed or quota exceeded
    }
  }
}

export function resetContractState(): AccountContractState {
  const initial = initialAccountContractState();
  saveContractState(initial);
  return initial;
}
