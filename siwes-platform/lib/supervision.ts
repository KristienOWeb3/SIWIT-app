/** Fictional browser-local supervision. Production requires server authority and a database transaction. */
import { hasBusinessCapability, type AccountContractState, type Membership, type Organization } from "./account-contract";
import type { DemoPlacement, DemoState, DemoWorkplace } from "./demo";

const CODE_LIFETIME_MS = 24 * 60 * 60 * 1000;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const UNAVAILABLE = "This supervision code is unavailable. Ask the student to generate a new code for your verified training site.";
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const WORKPLACE_IDS: Record<string, string> = { "coal-city": "enugu-tech", "lagoon-systems": "lagos-fintech" };

export interface SupervisionTarget {
  businessId: string;
  businessName: string;
  workplaceId: string;
  siteId: string;
  siteName: string;
  address: string;
  supervisorEmail: string;
  supervisorName: string;
  organizationSize?: string;
  trainingType?: string;
  trainingModel?: string;
  trainingActivities: string[];
}

export interface SupervisionTerms {
  businessId: string;
  siteId: string;
  supervisorEmail: string;
  periodStart: string;
  periodEnd: string;
  scheduledDays: string[];
  consent: true;
  transfer?: { previousEndsOn: string; schoolPermissionConfirmed: true };
}

export interface SupervisionInvitation {
  id: string;
  codeHash: string;
  studentEmail: string;
  institutionId: string;
  businessId: string;
  siteId: string;
  supervisorEmail: string;
  periodStart: string;
  periodEnd: string;
  scheduledDays: string[];
  consentVersion: 1;
  consentProfile: { businessName: string; siteName: string; address: string; supervisorName: string };
  issuedAt: string;
  expiresAt: string;
  status: "issued" | "accepted" | "declined" | "revoked" | "expired";
  closedAt?: string;
  acceptedBy?: string;
  placementId?: string;
  declineReason?: string;
  previousPlacementId?: string;
  transfer?: SupervisionTerms["transfer"];
}

export interface SupervisionPlacement extends DemoPlacement {
  id: string;
  workplaceId: string;
  businessId: string;
  siteId: string;
  supervisorEmail: string;
  supervisorName: string;
  periodStart: string;
  periodEnd: string;
  scheduledDays: string[];
  snapshot: {
    version: 1;
    recordedAt: string;
    businessName: string;
    siteName: string;
    address: string;
    supervisorName: string;
    supervisorEmail: string;
    organizationSize?: string;
    trainingType?: string;
    trainingModel?: string;
    trainingActivities: string[];
    studentName: string;
    institutionName: string;
    institutionId: string;
    course: string;
  };
}

export interface SupervisionAttempt { actorEmail: string; attemptedAt: string }

export interface SupervisionPreview {
  invitationId: string;
  studentName: string;
  institutionName: string;
  course: string;
  businessName: string;
  siteName: string;
  address: string;
  supervisorName: string;
  periodStart: string;
  periodEnd: string;
  scheduledDays: string[];
}

export interface SupervisionResult {
  ok: boolean;
  state: DemoState;
  error?: string;
  code?: string;
  invitation?: SupervisionInvitation;
  preview?: SupervisionPreview;
  placement?: DemoPlacement;
  alreadyAccepted?: boolean;
}

/** Stored demo data may be stale or corrupt; malformed consent can never activate a placement. */
export function isSupervisionInvitation(value: unknown): value is SupervisionInvitation {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!["id", "studentEmail", "institutionId", "businessId", "siteId", "supervisorEmail"].every((key) => typeof item[key] === "string" && !!(item[key] as string).trim())) return false;
  if (typeof item.codeHash !== "string" || !/^[a-f0-9]{64}$/.test(item.codeHash) || item.consentVersion !== 1
    || !["issued", "accepted", "declined", "revoked", "expired"].includes(String(item.status))
    || typeof item.periodStart !== "string" || typeof item.periodEnd !== "string" || !validDate(item.periodStart) || !validDate(item.periodEnd) || item.periodEnd < item.periodStart
    || !Array.isArray(item.scheduledDays) || !item.scheduledDays.length || !item.scheduledDays.every((day) => typeof day === "string" && DAYS.includes(day))
    || typeof item.issuedAt !== "string" || typeof item.expiresAt !== "string" || !Number.isFinite(Date.parse(item.issuedAt)) || !Number.isFinite(Date.parse(item.expiresAt)) || Date.parse(item.expiresAt) <= Date.parse(item.issuedAt)) return false;
  if (item.transfer) {
    const transfer = item.transfer as Record<string, unknown>;
    if (typeof transfer.previousEndsOn !== "string" || !validDate(transfer.previousEndsOn) || transfer.previousEndsOn >= item.periodStart || transfer.schoolPermissionConfirmed !== true) return false;
  }
  if (!item.consentProfile || typeof item.consentProfile !== "object" || !["businessName", "siteName", "address", "supervisorName"].every((key) => typeof (item.consentProfile as Record<string, unknown>)[key] === "string" && !!((item.consentProfile as Record<string, unknown>)[key] as string).trim())) return false;
  return true;
}

const emailOf = (value: string) => value.trim().toLowerCase();

export function supervisionDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function metadataOf(business: Organization) { return business.metadata; }

function hasTargetAuthority(contract: AccountContractState, member: Membership, business: Organization, siteId: string): boolean {
  return member.active && member.organizationType === "business" && !!member.userName?.trim()
    && hasBusinessCapability(contract, member.userEmail, business.id, "accept_and_supervise", siteId)
    && hasBusinessCapability(contract, member.userEmail, business.id, "sign_logbook", siteId);
}

/** Names and authority come from the current registry, never a form-supplied name or email alone. */
export function listSupervisionTargets(contract: AccountContractState): SupervisionTarget[] { return supervisionTargets(contract, true); }

function supervisionTargets(contract: AccountContractState, admissionsRequired: boolean): SupervisionTarget[] {
  return contract.organizations.filter((business) => business.type === "business" && business.verificationStatus === "verified" && (!admissionsRequired || metadataOf(business)?.admissionsOpen !== false))
    .flatMap((business) => business.units.filter((site) => site.businessId === business.id && site.isTrainingSite === true && !!site.name.trim() && !!site.address?.trim())
      .flatMap((site) => contract.memberships.filter((member) => member.organizationId === business.id && (admissionsRequired ? hasTargetAuthority(contract, member, business, site.id) : member.active && member.organizationType === "business" && !!member.userName?.trim() && hasBusinessCapability(contract, member.userEmail, business.id, "sign_logbook", site.id)))
        .map((member) => ({
          businessId: business.id, businessName: business.name, workplaceId: WORKPLACE_IDS[business.id] ?? business.id,
          siteId: site.id, siteName: site.name, address: site.address!.trim(), supervisorEmail: emailOf(member.userEmail), supervisorName: member.userName!.trim(),
          organizationSize: metadataOf(business)?.organizationSize, trainingType: metadataOf(business)?.trainingModel, trainingModel: metadataOf(business)?.trainingModel,
          trainingActivities: business.metadata?.trainingActivities?.slice() ?? [],
        }))));
}

function eligibleStudent(state: DemoState, contract: AccountContractState, actorEmail: string) {
  const email = emailOf(actorEmail);
  if (email !== emailOf(state.student.email)) return undefined;
  const roster = contract.rosterRecords.find((record) => emailOf(record.email) === email && (record.status === "claimed" || record.status === "eligible"));
  if (!roster) return undefined;
  const membership = contract.memberships.find((member) => member.active && emailOf(member.userEmail) === email && member.organizationId === roster.institutionId && member.roles.includes("student"));
  const institution = contract.organizations.find((org) => org.id === roster.institutionId && org.type === "institution" && org.verificationStatus === "verified");
  if (!membership || !institution) return undefined;
  return { roster, membership, institution };
}

function targetFor(contract: AccountContractState, binding: Pick<SupervisionTerms, "businessId" | "siteId" | "supervisorEmail">, existingRelationship = false) {
  return supervisionTargets(contract, !existingRelationship).find((target) => target.businessId === binding.businessId && target.siteId === binding.siteId && target.supervisorEmail === emailOf(binding.supervisorEmail));
}

function courseMatches(state: DemoState, target: SupervisionTarget): boolean {
  const workplace = state.workplaces.find((item) => item.id === target.workplaceId);
  return !workplace || workplace.relatedCourses.some((course) => course.toLowerCase() === state.student.course.toLowerCase());
}

function matchingPeriod(placement: DemoPlacement, date: string): boolean {
  return (!placement.periodStart || date >= placement.periodStart) && (!placement.periodEnd || date <= placement.periodEnd);
}

export function placementForWorkDate(state: DemoState, date: string): DemoPlacement | undefined {
  const placements = [state.scheduledPlacement, state.placement, ...(state.centerHistory ?? [])];
  const recordedAssignments = [...state.entries.filter((entry) => entry.date === date).map((entry) => entry.assignmentId), ...state.checkIns.filter((attendance) => attendance.date === date).map((attendance) => attendance.assignmentId)].filter((id): id is string => !!id);
  if (new Set(recordedAssignments).size > 1) return undefined;
  const recordedId = recordedAssignments[0];
  return placements.find((item) => item && item.workplaceId && (!recordedId || item.id === recordedId) && ["active", "scheduled", "ended"].includes(item.status ?? "") && matchingPeriod(item as DemoPlacement, date)) as DemoPlacement | undefined;
}

/** Derives scheduled/ended status using the agreed date, including a future transfer boundary. */
export function currentDemoPlacement(state: DemoState, date = supervisionDate()): DemoPlacement {
  const future = state.scheduledPlacement;
  if (future && date >= future.periodStart) {
    const status = date <= future.periodEnd ? "active" : "ended";
    return future.status === status ? future : { ...future, status };
  }
  const placement = state.placement;
  if (placement.periodStart && date < placement.periodStart) return placement.status === "scheduled" ? placement : { ...placement, status: "scheduled" };
  if (placement.periodEnd && date > placement.periodEnd) return placement.status === "ended" ? placement : { ...placement, status: "ended" };
  if (placement.status === "scheduled" && placement.periodStart && date >= placement.periodStart) return { ...placement, status: "active" };
  return placement;
}

export function refreshSupervisionPlacements(state: DemoState, now = new Date()): DemoState {
  const date = supervisionDate(now);
  const placement = currentDemoPlacement(state, date);
  const promote = state.scheduledPlacement && date >= state.scheduledPlacement.periodStart;
  const invitations = state.supervisionInvitations ?? [];
  const expired = invitations.some((item) => item.status === "issued" && new Date(item.expiresAt).getTime() <= now.getTime());
  if (placement === state.placement && !promote && !expired) return state;
  return { ...state, placement, ...(promote ? { scheduledPlacement: undefined } : {}), supervisionInvitations: expired ? invitations.map((item) => item.status === "issued" && new Date(item.expiresAt).getTime() <= now.getTime() ? { ...item, status: "expired", closedAt: now.toISOString() } : item) : invitations };
}

function validTransfer(state: DemoState, terms: SupervisionTerms, target: SupervisionTarget): boolean {
  const placement = state.placement;
  if (placement.status === "none") return !terms.transfer;
  if (state.scheduledPlacement || !placement.workplaceId || !["active", "scheduled", "ended"].includes(placement.status)) return false;
  if (terms.transfer?.schoolPermissionConfirmed !== true || !validDate(terms.transfer.previousEndsOn) || terms.transfer.previousEndsOn >= terms.periodStart) return false;
  if (placement.periodStart && terms.transfer.previousEndsOn < placement.periodStart) return false;
  if (placement.periodEnd && terms.transfer.previousEndsOn > placement.periodEnd) return false;
  const belongsToPrevious = (recordDate: string, assignmentId?: string) => assignmentId ? assignmentId === placement.id : (!placement.periodStart && !placement.selectedAt || recordDate >= (placement.periodStart ?? placement.selectedAt!)) && (!placement.periodEnd || recordDate <= placement.periodEnd);
  const cutoff = terms.transfer.previousEndsOn;
  if (state.entries.some((entry) => entry.date > cutoff && belongsToPrevious(entry.date, entry.assignmentId))
    || state.checkIns.some((attendance) => attendance.date > cutoff && belongsToPrevious(attendance.date, attendance.assignmentId))
    || state.weeklyReviews.some((review) => review.weekStart > cutoff && belongsToPrevious(review.weekStart, review.assignmentId))) return false;
  return placement.businessId !== target.businessId || placement.siteId !== target.siteId || emailOf(placement.supervisorEmail ?? "") !== target.supervisorEmail;
}

/** Browser-only, random 128-bit code. The raw code is returned once and never put in DemoState. */
export async function createSupervisionCode(state: DemoState, contract: AccountContractState, actorEmail: string, terms: SupervisionTerms, now = new Date()): Promise<SupervisionResult> {
  if (typeof window === "undefined" || !globalThis.crypto?.getRandomValues || !globalThis.crypto.subtle) return { ok: false, state, error: "Generate a supervision code in the signed-in browser." };
  const student = eligibleStudent(state, contract, actorEmail);
  const target = targetFor(contract, terms);
  const schedule = [...new Set(terms.scheduledDays)].filter((day) => DAYS.includes(day));
  if (!student || !target || terms.consent !== true || state.completion.status === "complete" || !courseMatches(state, target) || target.supervisorEmail === emailOf(actorEmail)
    || !validDate(terms.periodStart) || !validDate(terms.periodEnd) || terms.periodEnd < terms.periodStart || !schedule.length || schedule.length !== new Set(terms.scheduledDays).size
    || !validTransfer(state, terms, target)) return { ok: false, state, error: "Review your eligible school record, verified supervisor, training dates and any approved transfer before generating a code." };
  const invitations = state.supervisionInvitations ?? [];
  if (invitations.filter((item) => item.studentEmail === emailOf(actorEmail) && now.getTime() - new Date(item.issuedAt).getTime() < ATTEMPT_WINDOW_MS).length >= 5) return { ok: false, state, error: "Please wait before generating another supervision code." };
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const secret = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("").toUpperCase();
  const code = `SW-${secret.match(/.{4}/g)!.join("-")}`;
  const codeHash = await hashSupervisionCode(code);
  const invitation: SupervisionInvitation = {
    id: `supervision-${codeHash.slice(0, 24)}`, codeHash, studentEmail: emailOf(actorEmail), institutionId: student.roster.institutionId,
    businessId: target.businessId, siteId: target.siteId, supervisorEmail: target.supervisorEmail,
    periodStart: terms.periodStart, periodEnd: terms.periodEnd, scheduledDays: schedule, consentVersion: 1,
    consentProfile: { businessName: target.businessName, siteName: target.siteName, address: target.address, supervisorName: target.supervisorName },
    issuedAt: now.toISOString(), expiresAt: new Date(now.getTime() + CODE_LIFETIME_MS).toISOString(), status: "issued",
    ...(terms.transfer ? { transfer: { ...terms.transfer }, previousPlacementId: state.placement.id } : {}),
  };
  return { ok: true, code, invitation, state: { ...state, supervisionInvitations: [invitation, ...invitations.map((item) => item.status === "issued" && item.studentEmail === invitation.studentEmail ? { ...item, status: "revoked" as const, closedAt: now.toISOString() } : item)] } };
}

export async function hashSupervisionCode(code: string): Promise<string> {
  const normalized = code.trim().toUpperCase().replace(/[\s-]/g, "");
  if (!/^SW[A-F0-9]{32}$/.test(normalized)) throw new Error(UNAVAILABLE);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalized));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function resolveInvitation(state: DemoState, contract: AccountContractState, actorEmail: string, codeHash: string, now: Date) {
  if (!/^[a-f0-9]{64}$/.test(codeHash)) return undefined;
  const invitation = state.supervisionInvitations?.find((item) => item.codeHash === codeHash);
  if (!isSupervisionInvitation(invitation) || invitation.supervisorEmail !== emailOf(actorEmail) || invitation.studentEmail !== emailOf(state.student.email) || invitation.studentEmail === emailOf(actorEmail)) return undefined;
  const target = targetFor(contract, invitation, invitation.status === "accepted");
  const student = eligibleStudent(state, contract, invitation.studentEmail);
  if (!target || !student || student.roster.institutionId !== invitation.institutionId || !courseMatches(state, target)) return undefined;
  if (invitation.status !== "accepted" && (invitation.consentProfile.businessName !== target.businessName || invitation.consentProfile.siteName !== target.siteName || invitation.consentProfile.address !== target.address || invitation.consentProfile.supervisorName !== target.supervisorName)) return undefined;
  if (invitation.status !== "accepted" && (invitation.status !== "issued" || now.getTime() >= new Date(invitation.expiresAt).getTime())) return undefined;
  return { invitation, target, student };
}

function previewOf(invitation: SupervisionInvitation, target: SupervisionTarget, student: NonNullable<ReturnType<typeof eligibleStudent>>, state: DemoState): SupervisionPreview {
  return {
    invitationId: invitation.id, studentName: student.membership.userName?.trim() || state.student.name,
    institutionName: student.institution.name, course: student.roster.department, businessName: target.businessName,
    siteName: target.siteName, address: target.address, supervisorName: target.supervisorName,
    periodStart: invitation.periodStart, periodEnd: invitation.periodEnd, scheduledDays: invitation.scheduledDays.slice(),
  };
}

function capacityAvailable(state: DemoState, contract: AccountContractState, invitation: SupervisionInvitation): boolean {
  const business = contract.organizations.find((item) => item.id === invitation.businessId);
  if (!business || business.capacityLimit === undefined) return true;
  const existing = contract.supervisorAssignments.filter((assignment) => assignment.businessId === business.id && assignment.studentEmail !== invitation.studentEmail && ["accepted", "pending"].includes(assignment.status) && assignment.periodStart <= invitation.periodEnd && assignment.periodEnd >= invitation.periodStart);
  const count = new Set(existing.map((assignment) => assignment.studentEmail)).size;
  return count < business.capacityLimit && (!state.scheduledPlacement || state.scheduledPlacement.id === invitation.placementId);
}

/** Preview discloses only consented identification and terms. It never exposes logbook data. */
export function previewSupervisionCode(state: DemoState, contract: AccountContractState, actorEmail: string, codeHash: string, now = new Date()): SupervisionResult {
  const recent = (state.supervisionAttempts ?? []).filter((attempt) => now.getTime() - new Date(attempt.attemptedAt).getTime() < ATTEMPT_WINDOW_MS);
  if (recent.filter((attempt) => attempt.actorEmail === emailOf(actorEmail)).length >= 20) return { ok: false, state, error: UNAVAILABLE };
  const attempted = { ...state, supervisionAttempts: [...recent, { actorEmail: emailOf(actorEmail), attemptedAt: now.toISOString() }] };
  const found = resolveInvitation(attempted, contract, actorEmail, codeHash, now);
  if (!found) return { ok: false, state: attempted, error: UNAVAILABLE };
  return { ok: true, state: attempted, invitation: found.invitation, preview: previewOf(found.invitation, found.target, found.student, state), alreadyAccepted: found.invitation.status === "accepted" };
}

function acceptedPlacement(state: DemoState, placementId: string): DemoPlacement | undefined {
  return state.placement.id === placementId ? state.placement : state.scheduledPlacement?.id === placementId ? state.scheduledPlacement : state.centerHistory?.find((item) => item.id === placementId) as DemoPlacement | undefined;
}

/** One in-memory update demonstrates acceptance + assignment + consumed consent + notification. */
export function acceptSupervisionCode(state: DemoState, contract: AccountContractState, actorEmail: string, codeHash: string, now = new Date()): SupervisionResult {
  const found = resolveInvitation(state, contract, actorEmail, codeHash, now);
  if (!found) return { ok: false, state, error: UNAVAILABLE };
  const { invitation, target, student } = found;
  if (invitation.status === "accepted") {
    const placement = invitation.acceptedBy === emailOf(actorEmail) && invitation.placementId ? acceptedPlacement(state, invitation.placementId) : undefined;
    return placement ? { ok: true, state, placement, invitation, alreadyAccepted: true } : { ok: false, state, error: UNAVAILABLE };
  }
  if ((state.supervisionAttempts ?? []).filter((attempt) => attempt.actorEmail === emailOf(actorEmail) && now.getTime() - new Date(attempt.attemptedAt).getTime() < ATTEMPT_WINDOW_MS).length >= 20) return { ok: false, state, error: UNAVAILABLE };
  const terms: SupervisionTerms = { ...invitation, consent: true };
  if (state.completion.status === "complete" || !validTransfer(state, terms, target) || invitation.previousPlacementId !== (invitation.transfer ? state.placement.id : undefined) || !capacityAvailable(state, contract, invitation)) return { ok: false, state, error: UNAVAILABLE };
  const today = supervisionDate(now);
  const placement: SupervisionPlacement = {
    id: `placement-${invitation.id}`, workplaceId: target.workplaceId, businessId: target.businessId, siteId: target.siteId,
    status: today < invitation.periodStart ? "scheduled" : today <= invitation.periodEnd ? "active" : "ended",
    location: { label: target.siteName, address: target.address }, supervisorEmail: target.supervisorEmail, supervisorName: target.supervisorName,
    periodStart: invitation.periodStart, periodEnd: invitation.periodEnd, scheduledDays: invitation.scheduledDays.slice(),
    selectedAt: invitation.periodStart, acceptedAt: today, confirmedAt: today, declinedWorkplaceIds: state.placement.declinedWorkplaceIds,
    snapshot: { version: 1, recordedAt: now.toISOString(), businessName: target.businessName, siteName: target.siteName, address: target.address,
      supervisorName: target.supervisorName, supervisorEmail: target.supervisorEmail, organizationSize: target.organizationSize, trainingType: target.trainingType, trainingModel: target.trainingModel,
      trainingActivities: target.trainingActivities.slice(), studentName: student.membership.userName?.trim() || state.student.name,
      institutionName: student.institution.name, institutionId: invitation.institutionId, course: student.roster.department },
  };
  const accepted: SupervisionInvitation = { ...invitation, status: "accepted", closedAt: now.toISOString(), acceptedBy: emailOf(actorEmail), placementId: placement.id };
  const message = today === invitation.periodStart
    ? `Your industrial training at ${target.businessName}, ${target.siteName} (${target.address}), starts today. Your supervisor is ${target.supervisorName}.`
    : today < invitation.periodStart
      ? `Your placement at ${target.businessName}, ${target.siteName} (${target.address}), is confirmed. Your supervisor is ${target.supervisorName}. Training starts on ${invitation.periodStart}.`
      : `Your supervisor connection at ${target.businessName}, ${target.siteName} (${target.address}), is confirmed for the training period beginning ${invitation.periodStart}. Your supervisor is ${target.supervisorName}.`;
  let current: DemoPlacement = placement;
  let scheduledPlacement: SupervisionPlacement | undefined;
  let centerHistory = state.centerHistory ?? [];
  if (invitation.transfer && state.placement.workplaceId) {
    const previous = { ...state.placement, workplaceId: state.placement.workplaceId, periodEnd: invitation.transfer.previousEndsOn, endedAt: invitation.transfer.previousEndsOn };
    centerHistory = [previous, ...centerHistory.filter((item) => !previous.id || item.id !== previous.id)];
    if (today < invitation.periodStart) { current = { ...state.placement, periodEnd: invitation.transfer.previousEndsOn }; scheduledPlacement = placement; }
  }
  const existingWorkplace = state.workplaces.find((item) => item.id === target.workplaceId);
  const workplace: DemoWorkplace = { id: target.workplaceId, name: target.businessName, state: existingWorkplace?.state ?? "", city: existingWorkplace?.city ?? target.siteName,
    address: target.address, sector: existingWorkplace?.sector ?? "Training", relatedCourses: existingWorkplace?.relatedCourses ?? [student.roster.department],
    description: existingWorkplace?.description ?? "Fictional verified training-site example.", label: "Demo listing" };
  return { ok: true, placement, invitation: accepted, state: {
    ...state, placement: current, scheduledPlacement, centerHistory,
    workplaces: existingWorkplace ? state.workplaces : [...state.workplaces, workplace],
    supervisionInvitations: (state.supervisionInvitations ?? []).map((item) => item.id === invitation.id ? accepted : item.status === "issued" && item.studentEmail === invitation.studentEmail ? { ...item, status: "revoked", closedAt: now.toISOString() } : item),
    notifications: [{ id: `supervision-accepted-${invitation.id}`, date: today, message }, ...state.notifications],
  } };
}

export function declineSupervisionCode(state: DemoState, contract: AccountContractState, actorEmail: string, codeHash: string, reason = "The workplace cannot accept this placement.", now = new Date()): SupervisionResult {
  const found = resolveInvitation(state, contract, actorEmail, codeHash, now);
  if (!found || found.invitation.status !== "issued") return { ok: false, state, error: UNAVAILABLE };
  const closed = { ...found.invitation, status: "declined" as const, closedAt: now.toISOString(), declineReason: reason.trim().slice(0, 250) || "The workplace cannot accept this placement." };
  return { ok: true, invitation: closed, state: { ...state,
    supervisionInvitations: (state.supervisionInvitations ?? []).map((item) => item.id === closed.id ? closed : item),
    notifications: [{ id: `supervision-declined-${closed.id}`, date: supervisionDate(now), message: `${found.target.businessName} could not accept your supervisor connection. ${closed.declineReason}` }, ...state.notifications],
  } };
}

export function revokeSupervisionCode(state: DemoState, actorEmail: string, invitationId: string, now = new Date()): SupervisionResult {
  const invitation = state.supervisionInvitations?.find((item) => item.id === invitationId && item.studentEmail === emailOf(actorEmail) && item.studentEmail === emailOf(state.student.email));
  if (!invitation || invitation.status !== "issued") return { ok: false, state, error: UNAVAILABLE };
  const revoked = { ...invitation, status: "revoked" as const, closedAt: now.toISOString() };
  return { ok: true, invitation: revoked, state: { ...state, supervisionInvitations: (state.supervisionInvitations ?? []).map((item) => item.id === invitation.id ? revoked : item) } };
}

/** UI guard for the dated assignment; a new supervisor cannot certify another centre's work. */
export function canSupervisorReviewDate(state: DemoState, contract: AccountContractState, actorEmail: string, date: string): boolean {
  if (!validDate(date)) return false;
  const placement = placementForWorkDate(state, date);
  if (!placement?.businessId || !placement.siteId || !placement.supervisorEmail || emailOf(state.student.email) === emailOf(actorEmail)) return false;
  if (emailOf(placement.supervisorEmail) !== emailOf(actorEmail)) return false;
  const business = contract.organizations.find((org) => org.id === placement.businessId && org.type === "business");
  if (!business?.units.some((site) => site.id === placement.siteId && site.isTrainingSite && site.address?.trim())) return false;
  return hasBusinessCapability(contract, actorEmail, placement.businessId, "sign_logbook", placement.siteId);
}
