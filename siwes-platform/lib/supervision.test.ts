import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initialAccountContractState, type AccountContractState } from "./account-contract";
import { initialDemoState, loadDemoState, reduceDemo, saveDemoState, type DemoState } from "./demo";
import { acceptSupervisionCode, canSupervisorReviewDate, createSupervisionCode, currentDemoPlacement, declineSupervisionCode, hashSupervisionCode, listSupervisionTargets, previewSupervisionCode, refreshSupervisionPlacements, revokeSupervisionCode, type SupervisionTerms } from "./supervision";

const NOW = new Date("2026-10-01T09:00:00Z");
const STUDENT = "amara@example.test";
const SUPERVISOR = "enugu-sup@example.test";
const TERMS: SupervisionTerms = { businessId: "coal-city", siteId: "branch-enugu", supervisorEmail: SUPERVISOR, periodStart: "2026-10-01", periodEnd: "2026-12-31", scheduledDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], consent: true };

function addAdmissions(contract: AccountContractState, email: string, businessId: string, siteId: string) {
  return { ...contract, memberships: contract.memberships.map((member) => member.userEmail === email && member.organizationId === businessId ? {
    ...member, grants: [...member.grants, { id: `admit-${email}`, capability: "accept_and_supervise" as const, scope: { businessId, branchId: siteId, unitId: siteId }, grantedBy: "verified-owner", grantedAt: NOW.toISOString() }],
  } : member) };
}

async function issue(state = initialDemoState(), contract = initialAccountContractState(), terms = TERMS, now = NOW) {
  const result = await createSupervisionCode(state, contract, STUDENT, terms, now);
  expect(result.ok).toBe(true);
  return { state: result.state, contract, code: result.code!, hash: await hashSupervisionCode(result.code!), invitation: result.invitation! };
}

describe("consented Add supervisee in the fictional browser-local prototype", () => {
  beforeEach(() => {
    vi.stubGlobal("crypto", webcrypto);
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("offers the invited supervisor and excludes review-only, unverified and inactive people", () => {
    const contract = initialAccountContractState();
    const targets = listSupervisionTargets(contract);
    expect(targets.find((target) => target.supervisorEmail === SUPERVISOR)).toMatchObject({ businessId: "coal-city", siteId: "branch-enugu", workplaceId: "enugu-tech", supervisorName: "Enugu Supervisor" });
    expect(targets.some((target) => target.supervisorEmail === "supervisor@example.test")).toBe(false);
    const suspended = { ...contract, organizations: contract.organizations.map((org) => org.id === "coal-city" ? { ...org, verificationStatus: "suspended" as const } : org) };
    expect(listSupervisionTargets(suspended).some((target) => target.businessId === "coal-city")).toBe(false);
    const inactive = { ...contract, memberships: contract.memberships.map((member) => member.userEmail === SUPERVISOR ? { ...member, active: false } : member) };
    expect(listSupervisionTargets(inactive).some((target) => target.supervisorEmail === SUPERVISOR)).toBe(false);
  });

  it("generates unrelated unpredictable codes only in a browser and persists their digests, not the usable code", async () => {
    const first = await issue();
    const second = await issue(initialDemoState(), first.contract);
    expect(first.code).toMatch(/^SW-(?:[A-F0-9]{4}-){7}[A-F0-9]{4}$/);
    expect(second.code).not.toBe(first.code);
    expect(first.invitation.codeHash).toBe(first.hash);
    expect(first.invitation.expiresAt).toBe("2026-10-02T09:00:00.000Z");
    expect(JSON.stringify(first.state)).not.toContain(first.code);
    saveDemoState(first.state);
    expect(JSON.stringify(loadDemoState())).not.toContain(first.code);
    vi.stubGlobal("window", undefined);
    expect((await createSupervisionCode(initialDemoState(), first.contract, STUDENT, TERMS, NOW)).ok).toBe(false);
  });

  it("requires explicit consent, the eligible signed-in student and a real authorised supervisor", async () => {
    const state = initialDemoState();
    const contract = initialAccountContractState();
    expect((await createSupervisionCode(state, contract, "somebody@example.test", TERMS, NOW)).ok).toBe(false);
    expect((await createSupervisionCode(state, contract, STUDENT, { ...TERMS, consent: false } as unknown as SupervisionTerms, NOW)).ok).toBe(false);
    expect((await createSupervisionCode(state, contract, STUDENT, { ...TERMS, supervisorEmail: "invented@example.test" }, NOW)).ok).toBe(false);
    expect((await createSupervisionCode(state, contract, STUDENT, { ...TERMS, siteId: "made-up" }, NOW)).ok).toBe(false);
    const deactivated = { ...contract, rosterRecords: contract.rosterRecords.map((record) => record.email === STUDENT ? { ...record, status: "deactivated" as const } : record) };
    expect((await createSupervisionCode(state, deactivated, STUDENT, TERMS, NOW)).ok).toBe(false);
    const unrelated = { ...state, workplaces: state.workplaces.map((workplace) => workplace.id === "enugu-tech" ? { ...workplace, relatedCourses: ["Fine Art"] } : workplace) };
    expect((await createSupervisionCode(unrelated, contract, STUDENT, TERMS, NOW)).ok).toBe(false);
  });

  it("keeps permitted core linking available during an institution billing lapse", async () => {
    const contract = initialAccountContractState();
    contract.entitlements = contract.entitlements.map((entitlement) => ({ ...entitlement, status: "expired" }));
    const issued = await issue(initialDemoState(), contract);
    expect(acceptSupervisionCode(issued.state, contract, SUPERVISOR, issued.hash, NOW).ok).toBe(true);
  });

  it("validates dates and the actual agreed schedule", async () => {
    const state = initialDemoState();
    const contract = initialAccountContractState();
    for (const terms of [{ ...TERMS, periodStart: "2026-02-30" }, { ...TERMS, periodEnd: "2026-09-30" }, { ...TERMS, scheduledDays: [] }, { ...TERMS, scheduledDays: ["Someday"] }]) {
      expect((await createSupervisionCode(state, contract, STUDENT, terms, NOW)).ok).toBe(false);
    }
  });

  it("previews only minimal consenting identification and terms and masks all invalid code causes", async () => {
    const issued = await issue();
    const preview = previewSupervisionCode(issued.state, issued.contract, SUPERVISOR, issued.hash, NOW);
    expect(preview.ok).toBe(true);
    expect(preview.preview).toMatchObject({ studentName: "Amara Okafor", institutionName: "Palmgrove University", siteName: "Enugu Office", periodStart: TERMS.periodStart });
    expect(preview.preview).not.toHaveProperty("entries");
    expect(preview.preview).not.toHaveProperty("studentEmail");
    expect(preview.preview).not.toHaveProperty("signature");
    const wrongPerson = previewSupervisionCode(issued.state, issued.contract, "supervisor@example.test", issued.hash, NOW);
    const unknown = previewSupervisionCode(issued.state, issued.contract, SUPERVISOR, "0".repeat(64), NOW);
    const expired = previewSupervisionCode(issued.state, issued.contract, SUPERVISOR, issued.hash, new Date("2026-10-02T09:00:00Z"));
    expect(wrongPerson.error).toBe(unknown.error);
    expect(expired.error).toBe(unknown.error);
    expect(wrongPerson.preview).toBeUndefined();
    expect(wrongPerson.state.supervisionInvitations?.[0].status).toBe("issued");
    await expect(hashSupervisionCode("CARITAS/CE/2026/001")).rejects.toThrow("unavailable");
  });

  it("commits acceptance, exact assignment, single-use consumption and one accurate notification together", async () => {
    const issued = await issue();
    const accepted = acceptSupervisionCode(issued.state, issued.contract, SUPERVISOR, issued.hash, NOW);
    expect(accepted.ok).toBe(true);
    expect(accepted.state.placement).toMatchObject({ status: "active", businessId: "coal-city", siteId: "branch-enugu", supervisorEmail: SUPERVISOR, supervisorName: "Enugu Supervisor", periodStart: TERMS.periodStart, periodEnd: TERMS.periodEnd, location: { label: "Enugu Office", address: "Independence Layout, Enugu" } });
    expect(accepted.state.supervisionInvitations?.[0]).toMatchObject({ status: "accepted", acceptedBy: SUPERVISOR, placementId: accepted.state.placement.id });
    expect(accepted.state.notifications[0].message).toContain("starts today");
    expect(accepted.state.notifications[0].message).not.toContain(issued.code);
    expect(accepted.state.entries).toEqual([]);
    expect(accepted.state.checkIns).toEqual([]);
    const retried = acceptSupervisionCode(accepted.state, issued.contract, SUPERVISOR, issued.hash, new Date("2026-10-05T09:00:00Z"));
    expect(retried.ok).toBe(true);
    expect(retried.alreadyAccepted).toBe(true);
    expect(retried.state).toBe(accepted.state);
    expect(retried.state.notifications).toHaveLength(issued.state.notifications.length + 1);
    expect(acceptSupervisionCode(accepted.state, issued.contract, "supervisor@example.test", issued.hash, NOW).ok).toBe(false);
  });

  it("retains a source snapshot even after registry names or declared organisation details change", async () => {
    const contract = initialAccountContractState();
    contract.organizations = contract.organizations.map((org) => org.id === "coal-city" ? { ...org, metadata: { ...org.metadata, organizationSize: "Small", trainingModel: "learning_centre" } } : org);
    const issued = await issue(initialDemoState(), contract);
    const accepted = acceptSupervisionCode(issued.state, contract, SUPERVISOR, issued.hash, NOW);
    const snapshot = accepted.state.placement.snapshot;
    expect(snapshot).toMatchObject({ businessName: "Coal City Digital Studio", supervisorName: "Enugu Supervisor", organizationSize: "Small", trainingModel: "learning_centre" });
    expect(snapshot).not.toHaveProperty("employeeCount");
    contract.organizations.find((org) => org.id === "coal-city")!.name = "New business name";
    contract.memberships.find((member) => member.userEmail === SUPERVISOR)!.userName = "New display name";
    expect(accepted.state.placement.snapshot).toBe(snapshot);
  });

  it("closing new admissions preserves an existing assignment's review rights and idempotent receipt", async () => {
    const issued = await issue();
    const accepted = acceptSupervisionCode(issued.state, issued.contract, SUPERVISOR, issued.hash, NOW);
    const closed = { ...issued.contract, organizations: issued.contract.organizations.map((org) => org.id === "coal-city" ? { ...org, metadata: { ...org.metadata, admissionsOpen: false } } : org), memberships: issued.contract.memberships.map((member) => member.userEmail === SUPERVISOR ? { ...member, grants: member.grants.filter((grant) => grant.capability !== "accept_and_supervise") } : member) };
    expect(listSupervisionTargets(closed).some((target) => target.supervisorEmail === SUPERVISOR)).toBe(false);
    expect(canSupervisorReviewDate(accepted.state, closed, SUPERVISOR, TERMS.periodStart)).toBe(true);
    const receipt = acceptSupervisionCode(accepted.state, closed, SUPERVISOR, issued.hash, NOW);
    expect(receipt.alreadyAccepted).toBe(true);
    expect(receipt.state).toBe(accepted.state);
  });

  it("uses scheduled status for future dates and factual language for late acceptance", async () => {
    const future = await issue(initialDemoState(), initialAccountContractState(), { ...TERMS, periodStart: "2026-10-03" });
    const accepted = acceptSupervisionCode(future.state, future.contract, SUPERVISOR, future.hash, NOW);
    expect(accepted.state.placement.status).toBe("scheduled");
    expect(accepted.state.notifications[0].message).toContain("Training starts on 2026-10-03");
    const draft = reduceDemo(accepted.state, { type: "SAVE_ENTRY", date: "2026-10-01", summary: "Preparation notes", skills: "" });
    expect(draft.entries).toHaveLength(0);
    expect(reduceDemo(draft, { type: "SUBMIT_ENTRY", date: "2026-10-01" }).entries).toHaveLength(0);
    expect(draft.checkIns).toHaveLength(0);
    expect(currentDemoPlacement(accepted.state, "2026-10-03").status).toBe("active");
    expect(refreshSupervisionPlacements(accepted.state, new Date("2026-10-03T09:00:00Z")).placement.status).toBe("active");
    const late = await issue(initialDemoState(), initialAccountContractState(), { ...TERMS, periodStart: "2026-09-01" });
    const lateAcceptance = acceptSupervisionCode(late.state, late.contract, SUPERVISOR, late.hash, NOW);
    expect(lateAcceptance.state.notifications[0].message).toContain("period beginning 2026-09-01");
    expect(lateAcceptance.state.notifications[0].message).not.toContain("starts today");
  });

  it("rechecks current verification, site, grants, eligibility, admissions and capacity at acceptance", async () => {
    const issued = await issue();
    const variants: AccountContractState[] = [
      { ...issued.contract, organizations: issued.contract.organizations.map((org) => org.id === "coal-city" ? { ...org, verificationStatus: "suspended" } : org) },
      { ...issued.contract, organizations: issued.contract.organizations.map((org) => org.id === "coal-city" ? { ...org, units: org.units.map((unit) => ({ ...unit, isTrainingSite: false })) } : org) },
      { ...issued.contract, memberships: issued.contract.memberships.map((member) => member.userEmail === SUPERVISOR ? { ...member, grants: member.grants.filter((grant) => grant.capability !== "accept_and_supervise") } : member) },
      { ...issued.contract, memberships: issued.contract.memberships.map((member) => member.userEmail === SUPERVISOR ? { ...member, grants: member.grants.map((grant) => grant.capability === "accept_and_supervise" ? { ...grant, scope: { businessId: "coal-city", unitId: "wrong-site", branchId: "wrong-site" } } : grant) } : member) },
      { ...issued.contract, rosterRecords: issued.contract.rosterRecords.map((record) => record.email === STUDENT ? { ...record, status: "deactivated" } : record) },
      { ...issued.contract, organizations: issued.contract.organizations.map((org) => org.id === "coal-city" ? { ...org, metadata: { ...org.metadata, admissionsOpen: false } } : org) },
      { ...issued.contract, organizations: issued.contract.organizations.map((org) => org.id === "coal-city" ? { ...org, capacityLimit: 0 } : org) },
    ];
    for (const contract of variants) {
      const result = acceptSupervisionCode(issued.state, contract, SUPERVISOR, issued.hash, NOW);
      expect(result.ok).toBe(false);
      expect(result.state).toBe(issued.state);
      expect(result.state.supervisionInvitations?.[0].status).toBe("issued");
      expect(result.state.placement.status).toBe("none");
    }
  });

  it("closes declined codes without creating an assignment or allowing a later acceptance", async () => {
    const issued = await issue();
    const declined = declineSupervisionCode(issued.state, issued.contract, SUPERVISOR, issued.hash, "No available training place", NOW);
    expect(declined.ok).toBe(true);
    expect(declined.state.placement.status).toBe("none");
    expect(declined.state.supervisionInvitations?.[0].status).toBe("declined");
    expect(declined.state.notifications[0].message).toContain("No available training place");
    expect(acceptSupervisionCode(declined.state, issued.contract, SUPERVISOR, issued.hash, NOW).ok).toBe(false);
  });

  it("revokes or regenerates pending codes without accepting them or abandoning an existing placement", async () => {
    const first = await issue();
    expect(revokeSupervisionCode(first.state, SUPERVISOR, first.invitation.id, NOW).ok).toBe(false);
    const second = await issue(first.state, first.contract);
    expect(second.state.supervisionInvitations?.find((item) => item.id === first.invitation.id)?.status).toBe("revoked");
    expect(acceptSupervisionCode(second.state, second.contract, SUPERVISOR, first.hash, NOW).ok).toBe(false);
    const revoked = revokeSupervisionCode(second.state, STUDENT, second.invitation.id, NOW);
    expect(revoked.ok).toBe(true);
    expect(acceptSupervisionCode(revoked.state, second.contract, SUPERVISOR, second.hash, NOW).ok).toBe(false);
  });

  it("limits repeated generation and preview attempts locally without consuming or exposing a code", async () => {
    let state = initialDemoState();
    const contract = initialAccountContractState();
    for (let count = 0; count < 5; count++) state = (await createSupervisionCode(state, contract, STUDENT, TERMS, NOW)).state;
    expect((await createSupervisionCode(state, contract, STUDENT, TERMS, NOW)).ok).toBe(false);
    const invitation = state.supervisionInvitations![0];
    for (let count = 0; count < 20; count++) state = previewSupervisionCode(state, contract, SUPERVISOR, "0".repeat(64), NOW).state;
    const limited = previewSupervisionCode(state, contract, SUPERVISOR, invitation.codeHash, NOW);
    expect(limited.ok).toBe(false);
    expect(limited.preview).toBeUndefined();
    expect(acceptSupervisionCode(state, contract, SUPERVISOR, invitation.codeHash, NOW).ok).toBe(false);
    expect(state.supervisionInvitations![0].status).toBe("issued");
  });

  it("blocks self-supervision even if the student is also an approved workplace member", async () => {
    let contract = initialAccountContractState();
    const director = contract.memberships.find((member) => member.userEmail === SUPERVISOR)!;
    contract = { ...contract, memberships: [...contract.memberships, { ...director, id: "self-business", userEmail: STUDENT, userName: "Amara Okafor" }] };
    expect((await createSupervisionCode(initialDemoState(), contract, STUDENT, { ...TERMS, supervisorEmail: STUDENT }, NOW)).ok).toBe(false);
  });

  it("keeps the previous placement during a pending transfer and preserves history at the agreed non-overlapping boundary", async () => {
    const first = await issue();
    const accepted = acceptSupervisionCode(first.state, first.contract, SUPERVISOR, first.hash, NOW);
    const historical: DemoState = { ...accepted.state, entries: [{ date: "2026-10-01", summary: "Studio work", skills: "Design", status: "approved", assignmentId: accepted.state.placement.id }], weeklyReviews: [{ weekStart: "2026-09-28", status: "approved", feedback: "Historic review", supervisorName: "Enugu Supervisor", signature: "data:image/png;base64,aGVsbG8=", reviewedAt: "2026-10-01" }] };
    const contract = addAdmissions(first.contract, "supervisor@example.test", "lagoon-systems", "branch-ikeja");
    const transferTerms: SupervisionTerms = { ...TERMS, businessId: "lagoon-systems", siteId: "branch-ikeja", supervisorEmail: "supervisor@example.test", periodStart: "2026-10-05", transfer: { previousEndsOn: "2026-10-04", schoolPermissionConfirmed: true } };
    expect((await createSupervisionCode(historical, contract, STUDENT, { ...transferTerms, transfer: undefined }, NOW)).ok).toBe(false);
    expect((await createSupervisionCode(historical, contract, STUDENT, { ...transferTerms, transfer: { previousEndsOn: "2026-10-05", schoolPermissionConfirmed: true } }, NOW)).ok).toBe(false);
    const pending = await issue(historical, contract, transferTerms);
    expect(pending.state.placement).toBe(historical.placement);
    expect(revokeSupervisionCode(pending.state, STUDENT, pending.invitation.id, NOW).state.placement).toBe(historical.placement);
    const moved = acceptSupervisionCode(pending.state, contract, "supervisor@example.test", pending.hash, NOW);
    expect(moved.ok).toBe(true);
    expect(currentDemoPlacement(moved.state, "2026-10-01")).toMatchObject({ businessId: "coal-city", status: "active", periodEnd: "2026-10-04" });
    expect(currentDemoPlacement(moved.state, "2026-10-05")).toMatchObject({ businessId: "lagoon-systems", status: "active", supervisorEmail: "supervisor@example.test" });
    expect(moved.state.centerHistory?.[0]).toMatchObject({ businessId: "coal-city", endedAt: "2026-10-04", supervisorEmail: SUPERVISOR });
    expect(moved.state.entries).toBe(historical.entries);
    expect(moved.state.weeklyReviews).toBe(historical.weeklyReviews);
    expect(canSupervisorReviewDate(moved.state, contract, "supervisor@example.test", "2026-10-01")).toBe(false);
    expect(canSupervisorReviewDate(moved.state, contract, SUPERVISOR, "2026-10-05")).toBe(false);
    expect(canSupervisorReviewDate(moved.state, contract, "supervisor@example.test", "2026-10-05")).toBe(true);
  });

  it("preserves code digests, accepted snapshots and scheduled transfer data across local reloads", async () => {
    const issued = await issue();
    const accepted = acceptSupervisionCode(issued.state, issued.contract, SUPERVISOR, issued.hash, NOW);
    saveDemoState(accepted.state);
    const restored = loadDemoState();
    expect(restored.version).toBe(5);
    expect(restored.placement.snapshot).toEqual(accepted.state.placement.snapshot);
    expect(restored.supervisionInvitations?.[0].codeHash).toBe(issued.hash);
    expect(acceptSupervisionCode(restored, issued.contract, SUPERVISOR, issued.hash, NOW).alreadyAccepted).toBe(true);
  });

  it("rejects a transfer cutoff before old-centre work or attendance both at issuance and again at acceptance", async () => {
    const first = await issue();
    const accepted = acceptSupervisionCode(first.state, first.contract, SUPERVISOR, first.hash, NOW);
    const oldId = accepted.state.placement.id!;
    const contract = addAdmissions(first.contract, "supervisor@example.test", "lagoon-systems", "branch-ikeja");
    const transfer: SupervisionTerms = { ...TERMS, businessId: "lagoon-systems", siteId: "branch-ikeja", supervisorEmail: "supervisor@example.test", periodStart: "2026-10-05", transfer: { previousEndsOn: "2026-10-04", schoolPermissionConfirmed: true } };
    const draft = { date: "2026-10-06", summary: "Old studio work", skills: "Design", status: "draft" as const, assignmentId: oldId };
    expect((await createSupervisionCode({ ...accepted.state, entries: [draft] }, contract, STUDENT, transfer, new Date("2026-10-07T09:00:00Z"))).ok).toBe(false);
    expect((await createSupervisionCode({ ...accepted.state, checkIns: [{ date: draft.date, status: "confirmed", assignmentId: oldId }] }, contract, STUDENT, transfer, new Date("2026-10-07T09:00:00Z"))).ok).toBe(false);
    expect((await createSupervisionCode({ ...accepted.state, weeklyReviews: [{ weekStart: "2026-10-05", status: "approved", assignmentId: oldId }] }, contract, STUDENT, transfer, new Date("2026-10-07T09:00:00Z"))).ok).toBe(false);
    const nearTransfer: SupervisionTerms = { ...transfer, periodStart: "2026-10-02", transfer: { previousEndsOn: "2026-10-01", schoolPermissionConfirmed: true } };
    const pending = await issue(accepted.state, contract, nearTransfer);
    const workArrived = { ...pending.state, entries: [{ ...draft, date: "2026-10-02" }] };
    const blocked = acceptSupervisionCode(workArrived, contract, "supervisor@example.test", pending.hash, new Date("2026-10-02T08:00:00Z"));
    expect(blocked.ok).toBe(false);
    expect(blocked.state).toBe(workArrived);
    expect(blocked.state.placement.id).toBe(oldId);
    expect(blocked.state.entries[0].assignmentId).toBe(oldId);
  });

  it("an existing entry's immutable assignment overrides dates when considering another supervisor's access", async () => {
    const first = await issue();
    const accepted = acceptSupervisionCode(first.state, first.contract, SUPERVISOR, first.hash, NOW);
    const oldId = accepted.state.placement.id!;
    const contract = addAdmissions(first.contract, "supervisor@example.test", "lagoon-systems", "branch-ikeja");
    const inconsistentSnapshot: DemoState = {
      ...accepted.state,
      placement: { ...accepted.state.placement, id: "new-placement", businessId: "lagoon-systems", siteId: "branch-ikeja", supervisorEmail: "supervisor@example.test", periodStart: "2026-10-05" },
      centerHistory: [{ ...accepted.state.placement, workplaceId: "enugu-tech", periodEnd: "2026-10-04", endedAt: "2026-10-04" }],
      entries: [{ date: "2026-10-06", summary: "Original old-centre record", skills: "", status: "submitted", assignmentId: oldId }],
    };
    expect(canSupervisorReviewDate(inconsistentSnapshot, contract, "supervisor@example.test", "2026-10-06")).toBe(false);
    const missingAssignment = { ...inconsistentSnapshot, entries: [{ ...inconsistentSnapshot.entries[0], assignmentId: "removed-placement" }] };
    expect(canSupervisorReviewDate(missingAssignment, contract, "supervisor@example.test", "2026-10-06")).toBe(false);
  });

  it("permits late corrections, submission and completion after the agreed end while refusing out-of-period dates", async () => {
    const terms = { ...TERMS, periodStart: "2026-01-05", periodEnd: "2026-01-09" };
    const issued = await issue(initialDemoState(), initialAccountContractState(), terms);
    let ended = acceptSupervisionCode(issued.state, issued.contract, SUPERVISOR, issued.hash, NOW).state;
    expect(ended.placement.status).toBe("ended");
    expect(reduceDemo(ended, { type: "SAVE_ENTRY", date: "2026-01-10", summary: "Outside the placement", skills: "" })).toBe(ended);
    ended = reduceDemo(ended, { type: "SAVE_ENTRY", date: "2026-01-05", summary: "Dated work corrected after IT", skills: "Design" });
    expect(ended.entries[0]).toMatchObject({ status: "draft", assignmentId: ended.placement.id });
    ended = reduceDemo(ended, { type: "SUBMIT_ENTRY", date: "2026-01-05" });
    expect(ended.entries[0].status).toBe("submitted");
    ended = reduceDemo(ended, { type: "REVIEW_ENTRY", date: "2026-01-05", status: "approved" });
    ended = reduceDemo(ended, { type: "REVIEW_WEEK", weekStart: "2026-01-05", feedback: "Complete and accurate", supervisorName: "Enugu Supervisor", signature: "data:image/png;base64,aGVsbG8=", status: "approved", date: "2026-01-12" });
    expect(ended.weeklyReviews[0].assignmentId).toBe(ended.placement.id);
    const complete = reduceDemo(ended, { type: "MARK_COMPLETE", date: "2026-01-12", report: "Finished IT report" });
    expect(complete.completion.status).toBe("complete");
  });

  it("rejects malformed stored expiry and changed consent terms without disclosing a student", async () => {
    const issued = await issue();
    const malformed = { ...issued.state, supervisionInvitations: [{ ...issued.invitation, expiresAt: "not-a-date" }] };
    expect(previewSupervisionCode(malformed, issued.contract, SUPERVISOR, issued.hash, NOW).preview).toBeUndefined();
    expect(acceptSupervisionCode(malformed, issued.contract, SUPERVISOR, issued.hash, NOW).ok).toBe(false);
    saveDemoState(malformed);
    expect(loadDemoState().supervisionInvitations).toEqual([]);
    const changed = { ...issued.state, supervisionInvitations: [{ ...issued.invitation, periodEnd: "2026-09-30" }] };
    expect(acceptSupervisionCode(changed, issued.contract, SUPERVISOR, issued.hash, NOW).ok).toBe(false);
    const movedSite = { ...issued.contract, organizations: issued.contract.organizations.map((org) => org.id === "coal-city" ? { ...org, units: org.units.map((site) => ({ ...site, address: "A different physical location" })) } : org) };
    expect(acceptSupervisionCode(issued.state, movedSite, SUPERVISOR, issued.hash, NOW).ok).toBe(false);
  });

  it("preserves pending dated drafts while permitting no attendance submission until an accepted period exists", () => {
    const initial = initialDemoState();
    const draft = reduceDemo(initial, { type: "SAVE_ENTRY", date: "2026-10-01", summary: "Draft notes awaiting my supervisor", skills: "Preparation" });
    expect(draft.entries[0]).toMatchObject({ status: "draft" });
    expect(draft.entries[0].assignmentId).toBeUndefined();
    expect(reduceDemo(draft, { type: "SUBMIT_ENTRY", date: "2026-10-01" })).toBe(draft);
    expect(draft.checkIns).toEqual([]);
  });
});
