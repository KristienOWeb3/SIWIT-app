import { describe, expect, it, vi } from "vitest";
import { initialDemoState, loadDemoState, missingEvidenceWeeks, reduceDemo, saveDemoState, studentAnnouncements, type DemoState } from "./demo";

function activePlacement(): DemoState {
  const state = initialDemoState();
  // Existing accepted records remain usable after the old linking actions are retired.
  return { ...state, placement: { workplaceId: "enugu-tech", status: "active", location: { label: "Enugu branch", address: "Independence Layout, Enugu" }, selectedAt: "2026-01-01", confirmedAt: "2026-01-03", declinedWorkplaceIds: [] } };
}

function completedPlacement(): DemoState {
  let state = activePlacement();
  state = reduceDemo(state, { type: "SAVE_ENTRY", date: "2026-01-05", summary: "Worked on cabling", skills: "Networking" });
  state = reduceDemo(state, { type: "SUBMIT_ENTRY", date: "2026-01-05" });
  state = reduceDemo(state, { type: "REVIEW_ENTRY", date: "2026-01-05", status: "approved" });
  state = reduceDemo(state, { type: "REVIEW_WEEK", feedback: "Good progress", supervisorName: "Jane Supervisor", signature: "data:image/png;base64,iVBORw0KGgo=", weekStart: "2026-01-05", status: "approved" });
  return reduceDemo(state, { type: "MARK_COMPLETE", report: "Completed logbook and report" });
}

describe("fictional SIWES presentation state", () => {
  it("requires a named, signed weekly remark and preserves its actual sign-off date", () => {
    let state = activePlacement();
    state = reduceDemo(state, { type: "SAVE_ENTRY", date: "2026-01-05", summary: "Tested the network", skills: "Diagnostics" });
    state = reduceDemo(state, { type: "SUBMIT_ENTRY", date: "2026-01-05" });
    state = reduceDemo(state, { type: "REVIEW_ENTRY", date: "2026-01-05", status: "approved" });
    const action = { type: "REVIEW_WEEK" as const, weekStart: "2026-01-05", status: "approved" as const, feedback: "  Accurate work  ", supervisorName: "  Jane Supervisor  ", signature: "data:image/png;base64,iVBORw0KGgo=", date: "2026-01-09" };
    expect(reduceDemo(state, { ...action, feedback: "" })).toBe(state);
    expect(reduceDemo(state, { ...action, supervisorName: "" })).toBe(state);
    expect(reduceDemo(state, { ...action, signature: "" })).toBe(state);
    expect(reduceDemo(state, { ...action, signature: "javascript:alert(1)" })).toBe(state);
    expect(reduceDemo(state, { ...action, date: "2026-01-04" })).toBe(state);
    const signed = reduceDemo(state, action);
    expect(signed.weeklyReviews[0]).toMatchObject({ feedback: "Accurate work", supervisorName: "Jane Supervisor", signature: action.signature, reviewedAt: "2026-01-09" });
    expect(reduceDemo(signed, { ...action, feedback: "Replaced", date: "2026-01-12" })).toBe(signed);
  });

  it("completes a legacy signature without rewriting or discarding the earlier review", () => {
    let state = activePlacement();
    state = reduceDemo(state, { type: "SAVE_ENTRY", date: "2026-01-05", summary: "Tested the network", skills: "Diagnostics" });
    state = reduceDemo(state, { type: "SUBMIT_ENTRY", date: "2026-01-05" });
    state = reduceDemo(state, { type: "REVIEW_ENTRY", date: "2026-01-05", status: "approved" });
    const prior = { weekStart: "2026-01-05", status: "approved" as const, feedback: "Careful testing." };
    state = { ...state, weeklyReviews: [prior] };
    const action = { type: "REVIEW_WEEK" as const, weekStart: prior.weekStart, status: "approved" as const, feedback: prior.feedback, supervisorName: "Jane Supervisor", signature: "data:image/png;base64,iVBORw0KGgo=", date: "2026-09-30", completeLegacySignature: true };
    expect(reduceDemo(state, { ...action, completeLegacySignature: false })).toBe(state);
    expect(reduceDemo(state, { ...action, feedback: "Rewritten review" })).toBe(state);
    const signed = reduceDemo(state, action);
    expect(signed.weeklyReviews).toHaveLength(1);
    expect(signed.weeklyReviews[0]).toMatchObject({ feedback: prior.feedback, reviewedAt: "2026-09-30", legacyReview: prior });
    expect(reduceDemo(signed, action)).toBe(signed);
  });

  it("allows each supervisor to sign their own part of a midweek transfer once, preserving both remarks", () => {
    const initial = activePlacement();
    const state: DemoState = { ...initial, entries: [
      { date: "2026-01-05", summary: "Old-centre Monday", skills: "Design", status: "approved", assignmentId: "old-placement" },
      { date: "2026-01-06", summary: "Old-centre Tuesday", skills: "Design", status: "approved", assignmentId: "old-placement" },
      { date: "2026-01-07", summary: "New-centre Wednesday", skills: "Engineering", status: "approved", assignmentId: "new-placement" },
      { date: "2026-01-09", summary: "New-centre Friday", skills: "Engineering", status: "approved", assignmentId: "new-placement" },
    ] };
    const oldAction = { type: "REVIEW_WEEK" as const, weekStart: "2026-01-05", assignmentId: "old-placement", status: "approved" as const, feedback: "Careful work at the first centre", supervisorName: "Previous Supervisor", signature: "data:image/png;base64,aGVsbG8=", date: "2026-01-06" };
    expect(reduceDemo(state, { ...oldAction, assignmentId: undefined })).toBe(state);
    expect(reduceDemo(state, { ...oldAction, assignmentId: "unknown-placement" })).toBe(state);
    const oldSigned = reduceDemo(state, oldAction);
    expect(oldSigned.weeklyReviews[0]).toMatchObject({ weekStart: "2026-01-05", assignmentId: "old-placement", feedback: oldAction.feedback, signature: oldAction.signature, reviewedAt: "2026-01-06" });
    const newAction = { ...oldAction, assignmentId: "new-placement", feedback: "Good transition at the new centre", supervisorName: "New Supervisor", signature: "data:image/png;base64,d29ybGQ=", date: "2026-01-09" };
    const bothSigned = reduceDemo(oldSigned, newAction);
    expect(bothSigned.weeklyReviews).toHaveLength(2);
    expect(bothSigned.weeklyReviews.find((review) => review.assignmentId === "old-placement")).toBe(oldSigned.weeklyReviews[0]);
    expect(bothSigned.weeklyReviews.find((review) => review.assignmentId === "new-placement")).toMatchObject({ feedback: newAction.feedback, supervisorName: newAction.supervisorName, signature: newAction.signature, reviewedAt: newAction.date });
    expect(reduceDemo(bothSigned, oldAction)).toBe(bothSigned);
    expect(reduceDemo(bothSigned, { ...oldAction, feedback: "Rewritten old work", completeLegacySignature: true })).toBe(bothSigned);
    expect(reduceDemo(bothSigned, newAction)).toBe(bothSigned);
  });

  it("signs an approved assignment without another supervisor's unfinished entries blocking it", () => {
    const state: DemoState = { ...activePlacement(), entries: [
      { date: "2026-01-05", summary: "Old-centre work", skills: "", status: "approved", assignmentId: "old-placement" },
      { date: "2026-01-07", summary: "New-centre work", skills: "", status: "submitted", assignmentId: "new-placement" },
    ] };
    const action = { type: "REVIEW_WEEK" as const, weekStart: "2026-01-05", assignmentId: "old-placement", status: "approved" as const, feedback: "Completed former placement", supervisorName: "Previous Supervisor", signature: "data:image/png;base64,aGVsbG8=", date: "2026-01-06" };
    const oldSigned = reduceDemo(state, action);
    expect(oldSigned.weeklyReviews[0].assignmentId).toBe("old-placement");
    expect(reduceDemo(oldSigned, { ...action, assignmentId: "new-placement", date: "2026-01-09" })).toBe(oldSigned);
  });

  it("infers a single assignment and keeps a legacy unassigned review untouched beside the new record", () => {
    const legacy = { weekStart: "2026-01-05", status: "approved" as const, feedback: "Historic remark", supervisorName: "Historic Supervisor", signature: "data:image/png;base64,aGVsbG8=", reviewedAt: "2026-01-09" };
    const state: DemoState = { ...activePlacement(), entries: [{ date: "2026-01-07", summary: "Current assignment work", skills: "", status: "approved", assignmentId: "new-placement" }], weeklyReviews: [legacy] };
    const action = { type: "REVIEW_WEEK" as const, weekStart: "2026-01-05", status: "approved" as const, feedback: "New assignment remark", supervisorName: "New Supervisor", signature: "data:image/png;base64,d29ybGQ=", date: "2026-01-09" };
    const signed = reduceDemo(state, action);
    expect(signed.weeklyReviews).toHaveLength(2);
    expect(signed.weeklyReviews.find((review) => review.assignmentId === undefined)).toBe(legacy);
    expect(signed.weeklyReviews.find((review) => review.assignmentId === "new-placement")?.feedback).toBe(action.feedback);
    expect(reduceDemo(signed, action)).toBe(signed);
  });

  it("deactivates the replaced placement chain instead of allowing a stale client to activate it", () => {
    const first = initialDemoState();
    expect(reduceDemo(first, { type: "SELECT_LOCATION", label: "Branch", address: "Street" })).toBe(first);
    expect(reduceDemo(first, { type: "CONFIRM_TRAINING" })).toBe(first);
    expect(reduceDemo(first, { type: "SELECT_TRAINING_CENTER", workplaceId: "unknown" })).toBe(first);
    const unrelated = { ...first, workplaces: [{ ...first.workplaces[0], relatedCourses: ["Fine Art"] }, ...first.workplaces.slice(1)] };
    expect(reduceDemo(unrelated, { type: "SELECT_TRAINING_CENTER", workplaceId: "enugu-tech" })).toBe(unrelated);
    expect(reduceDemo(first, { type: "SELECT_TRAINING_CENTER", workplaceId: "enugu-tech", date: "2026-01-01" })).toBe(first);
    const selected: DemoState = { ...first, placement: { ...first.placement, workplaceId: "enugu-tech", status: "desired" } };
    expect(reduceDemo(selected, { type: "ACCEPT_TRAINING_CENTER", date: "2026-01-02" })).toBe(selected);
    const accepted: DemoState = { ...selected, placement: { ...selected.placement, status: "accepted", location: { label: "Branch", address: "Street" } } };
    expect(reduceDemo(accepted, { type: "SELECT_LOCATION", label: "Other branch", address: "Street" })).toBe(accepted);
    expect(reduceDemo(accepted, { type: "CONFIRM_TRAINING", date: "2026-01-03" })).toBe(accepted);
    expect(first.workplaces.every((workplace) => workplace.label === "Demo listing")).toBe(true);
  });

  it("deactivates the old decline route and leaves pending consent handling to supervision codes", () => {
    const first = initialDemoState();
    const desired: DemoState = { ...first, placement: { ...first.placement, status: "desired", workplaceId: "enugu-tech" } };
    const declined = reduceDemo(desired, { type: "DECLINE_TRAINING_CENTER" });
    expect(declined).toBe(desired);
    expect(declined.placement.status).toBe("desired");
  });

  it("does not abandon an existing placement when a stale client requests a centre change", () => {
    let state = activePlacement();
    state = reduceDemo(state, { type: "SAVE_ENTRY", date: "2026-01-05", summary: "Configured a switch", skills: "Networking" });
    state = reduceDemo(state, { type: "SUBMIT_ENTRY", date: "2026-01-05" });
    const changed = reduceDemo(state, { type: "CHANGE_TRAINING_CENTER", date: "2026-01-12" });
    expect(changed).toBe(state);
    expect(changed.placement.status).toBe("active");
    expect(changed.entries).toEqual(state.entries);
    expect(changed.checkIns).toEqual(state.checkIns);
    expect(reduceDemo(changed, { type: "SELECT_TRAINING_CENTER", workplaceId: "lagos-fintech" })).toBe(changed);
  });

  it("limits work descriptions and resubmits disputed attendance without an arrival time", () => {
    const active = activePlacement();
    expect(reduceDemo(active, { type: "SAVE_ENTRY", date: "2026-01-05", summary: "x".repeat(801), skills: "" })).toBe(active);
    const draft = reduceDemo(active, { type: "SAVE_ENTRY", date: "2026-01-05", summary: "Configured a switch", skills: "Networking" });
    const submitted = reduceDemo(draft, { type: "SUBMIT_ENTRY", date: "2026-01-05" });
    expect(submitted.checkIns[0]).toMatchObject({ date: "2026-01-05", status: "pending" });
    expect(submitted.checkIns[0].time).toBeUndefined();
    expect(reduceDemo(submitted, { type: "RETRY_CHECKIN", date: "2026-01-05" })).toBe(submitted);
    const disputed = reduceDemo(submitted, { type: "CONFIRM_CHECKIN", date: "2026-01-05", status: "disputed", note: "Please confirm the work date" });
    const retried = reduceDemo(disputed, { type: "RETRY_CHECKIN", date: "2026-01-05" });
    expect(retried.checkIns[0]).toMatchObject({ date: "2026-01-05", status: "pending" });
    expect(retried.checkIns[0].time).toBeUndefined();
    expect(retried.checkIns[0].note).toBeUndefined();
  });

  it("allows the institution to add eligible student records once", () => {
    const first = initialDemoState();
    expect(reduceDemo(first, { type: "ADD_STUDENT", email: "invalid", matricNumber: "IT-002", department: "Engineering" })).toBe(first);
    const added = reduceDemo(first, { type: "ADD_STUDENT", email: "  SECOND@EXAMPLE.TEST ", matricNumber: " IT-002 ", department: " Engineering " });
    expect(added.studentRoster[0]).toEqual({ email: "second@example.test", matricNumber: "IT-002", department: "Engineering" });
    expect(reduceDemo(added, { type: "ADD_STUDENT", email: "second@example.test", matricNumber: "IT-003", department: "Engineering" })).toBe(added);
  });

  it("posts a school announcement while hiding staff identity from the student view", () => {
    const first = initialDemoState();
    expect(reduceDemo(first, { type: "POST_ANNOUNCEMENT", title: "", body: "Bring forms", postedBy: "Coordinator" })).toBe(first);
    expect(reduceDemo(first, { type: "POST_ANNOUNCEMENT", title: "Orientation", body: " ", postedBy: "Coordinator" })).toBe(first);
    expect(reduceDemo(first, { type: "POST_ANNOUNCEMENT", title: "Orientation", body: "Bring forms", postedBy: " " })).toBe(first);
    expect(reduceDemo(first, { type: "POST_ANNOUNCEMENT", title: "x".repeat(121), body: "Bring forms", postedBy: "Coordinator" })).toBe(first);
    expect(reduceDemo(first, { type: "POST_ANNOUNCEMENT", title: "Orientation", body: "x".repeat(2001), postedBy: "Coordinator" })).toBe(first);
    const posted = reduceDemo(first, { type: "POST_ANNOUNCEMENT", title: "  Orientation  ", body: "  Bring your forms.  ", postedBy: "  SIWES Coordinator  ", date: "2026-09-29" });
    expect(posted.announcements[0]).toMatchObject({ date: "2026-09-29", title: "Orientation", body: "Bring your forms.", postedBy: "SIWES Coordinator" });
    expect(studentAnnouncements(posted)[0]).toEqual({ id: posted.announcements[0].id, date: "2026-09-29", title: "Orientation", body: "Bring your forms." });
    expect(posted.notifications[0].message).not.toContain("Coordinator");
  });

  it("creates attendance from the daily logbook and lets the supervisor confirm it", () => {
    const state = activePlacement();
    const date = "2026-01-05";
    const draft = reduceDemo(state, { type: "SAVE_ENTRY", date, summary: "Built a network cable", skills: "Networking" });
    expect(draft.checkIns).toHaveLength(0);
    const pending = reduceDemo(draft, { type: "SUBMIT_ENTRY", date });
    expect(pending.checkIns[0]).toMatchObject({ date, status: "pending" });
    expect(reduceDemo(pending, { type: "SUBMIT_ENTRY", date })).toBe(pending);
    const disputed = reduceDemo(pending, { type: "CONFIRM_CHECKIN", date, status: "disputed", note: "Please verify the work day" });
    expect(disputed.checkIns[0]).toMatchObject({ status: "disputed", note: "Please verify the work day" });
    expect(reduceDemo(disputed, { type: "CONFIRM_CHECKIN", date, status: "confirmed" })).toBe(disputed);
  });

  it("moves dated entries through draft, submission, changes, and approval", () => {
    const date = "2026-01-05";
    const active = activePlacement();
    const draft = reduceDemo(active, { type: "SAVE_ENTRY", date, summary: "  Tested a network cable  ", skills: "Diagnostics" });
    expect(draft.entries[0]).toMatchObject({ summary: "Tested a network cable", status: "draft" });
    expect(reduceDemo(draft, { type: "REVIEW_ENTRY", date, status: "approved" })).toBe(draft);
    const submitted = reduceDemo(draft, { type: "SUBMIT_ENTRY", date });
    expect(reduceDemo(submitted, { type: "SAVE_ENTRY", date, summary: "Changed", skills: "" })).toBe(submitted);
    const changes = reduceDemo(submitted, { type: "REVIEW_ENTRY", date, status: "needs_changes", feedback: "Add details" });
    const revised = reduceDemo(changes, { type: "SAVE_ENTRY", date, summary: "Tested cable and documented results", skills: "Diagnostics" });
    expect(revised.entries[0].status).toBe("draft");
    const resubmitted = reduceDemo(revised, { type: "SUBMIT_ENTRY", date });
    const approved = reduceDemo(resubmitted, { type: "REVIEW_ENTRY", date, status: "approved" });
    expect(approved.entries[0].status).toBe("approved");
    expect(reduceDemo(approved, { type: "REVIEW_WEEK", feedback: "Good progress", supervisorName: "Jane Supervisor", signature: "data:image/png;base64,iVBORw0KGgo=", weekStart: date, status: "approved" }).weeklyReviews[0].status).toBe("approved");
  });

  it("records incidents, 365-day simulation, and completion with approved weekly work", () => {
    let state = activePlacement();
    state = reduceDemo(state, { type: "FILE_INCIDENT", date: "2026-01-05", description: "  Lab power outage ", studentEmail: "amara@example.test", studentName: "Amara Okafor", institution: "Caritas University" });
    expect(state.incidents[0]).toMatchObject({ status: "open", description: "Lab power outage", studentEmail: "amara@example.test", institution: "Caritas University" });
    state = reduceDemo(state, { type: "RESPOND_INCIDENT", id: state.incidents[0].id, response: "Move to backup lab" });
    expect(state.incidents[0].status).toBe("responded");
    state = reduceDemo(state, { type: "SIMULATE_PAYMENT", date: "2026-01-01" });
    expect(state.entitlement).toMatchObject({ status: "active", provider: "OPay simulation", expiresAt: "2027-01-01" });
    expect(reduceDemo(state, { type: "MARK_COMPLETE", report: "Finished" })).toBe(state);
    state = reduceDemo(state, { type: "SAVE_ENTRY", date: "2026-01-05", summary: "Worked on cabling", skills: "Networking" });
    state = reduceDemo(state, { type: "SUBMIT_ENTRY", date: "2026-01-05" });
    state = reduceDemo(state, { type: "REVIEW_ENTRY", date: "2026-01-05", status: "approved" });
    state = reduceDemo(state, { type: "REVIEW_WEEK", feedback: "Good progress", supervisorName: "Jane Supervisor", signature: "data:image/png;base64,iVBORw0KGgo=", weekStart: "2026-01-05", status: "approved" });
    const completed = reduceDemo(state, { type: "MARK_COMPLETE", report: "  Completed logbook and report  " });
    expect(completed.completion).toMatchObject({ status: "complete", report: "Completed logbook and report" });
    expect(completed.notifications[0].message).toBe("Your logbook is ready for printing.");
  });

  it("asks for one image per worked week, not one every day", () => {
    const entries = [
      { date: "2026-01-05", status: "submitted" as const },
      { date: "2026-01-06", status: "approved" as const },
      { date: "2026-01-12", status: "submitted" as const },
      { date: "2026-01-19", status: "draft" as const },
    ];
    expect(missingEvidenceWeeks(entries, ["2026-01-07"])).toEqual(["2026-01-12"]);
    expect(missingEvidenceWeeks(entries, ["2026-01-07", "2026-01-14"])).toEqual([]);
  });

  it("blocks final institution approval without an active entitlement", () => {
    const completed = completedPlacement();
    expect(completed.completion.status).toBe("complete");
    expect(reduceDemo(completed, { type: "APPROVE_FINAL", date: "2026-09-28" })).toBe(completed);
    const expired = reduceDemo(completed, { type: "SIMULATE_PAYMENT", date: "2025-01-01" });
    expect(reduceDemo(expired, { type: "APPROVE_FINAL", date: "2026-09-28" })).toBe(expired);
  });

  it("records final institution approval after a simulated active entitlement", () => {
    const completed = completedPlacement();
    const entitled = reduceDemo(completed, { type: "SIMULATE_PAYMENT", date: "2026-01-01" });
    const approved = reduceDemo(entitled, { type: "APPROVE_FINAL", date: "2026-09-28" });
    expect(approved.finalApproval).toEqual({ status: "approved", approvedAt: "2026-09-28" });
    expect(reduceDemo(approved, { type: "APPROVE_FINAL", date: "2026-09-28" })).toBe(approved);
  });

  it("persists locally and resets invalid data", () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("window", { localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    } });
    const state = activePlacement();
    saveDemoState(state);
    expect(loadDemoState().placement.status).toBe("active");
    const priorSnapshot = { ...state } as Partial<DemoState>;
    delete priorSnapshot.finalApproval;
    delete priorSnapshot.announcements;
    priorSnapshot.version = 3 as DemoState["version"];
    storage.set("siwes-platform-fictional-demo-v1", JSON.stringify(priorSnapshot));
    expect(loadDemoState().finalApproval.status).toBe("pending");
    expect(loadDemoState().announcements).toEqual([]);
    expect(loadDemoState().version).toBe(5);
    const v1Active = { ...state, version: 1, placement: { workplaceId: "enugu-tech", status: "active", requestedAt: "2026-01-01", approvedAt: "2026-01-02", confirmedAt: "2026-01-03" } };
    storage.set("siwes-platform-fictional-demo-v1", JSON.stringify(v1Active));
    expect(loadDemoState().placement).toMatchObject({ status: "active", location: { label: "Enugu", address: "Independence Layout, Enugu" }, selectedAt: "2026-01-01", acceptedAt: "2026-01-02", confirmedAt: "2026-01-03" });
    const v1Approved = { ...v1Active, placement: { workplaceId: "enugu-tech", status: "institution_approved", requestedAt: "2026-01-01", approvedAt: "2026-01-02" } };
    storage.set("siwes-platform-fictional-demo-v1", JSON.stringify(v1Approved));
    expect(loadDemoState().placement).toMatchObject({ status: "none", location: null });
    expect(loadDemoState().retiredPlacementRequests?.[0]).toMatchObject({ status: "desired", selectedAt: "2026-01-01" });
    storage.set("siwes-platform-fictional-demo-v1", JSON.stringify({ ...v1Active, placement: { workplaceId: "enugu-tech", status: "requested", requestedAt: "2026-01-01" } }));
    expect(loadDemoState().placement.status).toBe("none");
    expect(loadDemoState().retiredPlacementRequests?.[0].status).toBe("desired");
    storage.set("siwes-platform-fictional-demo-v1", JSON.stringify({ ...v1Active, placement: { workplaceId: null, status: "none" } }));
    expect(loadDemoState().placement).toMatchObject({ status: "none", workplaceId: null, location: null });
    storage.set("siwes-platform-fictional-demo-v1", JSON.stringify({ ...state, placement: { workplaceId: "enugu-tech", status: "active", location: null } }));
    expect(loadDemoState().placement.status).toBe("none");
    const v2Accepted = { ...state, version: 2, placement: { workplaceId: "enugu-tech", status: "arrived", location: { label: "Enugu", address: "Independence Layout, Enugu" }, selectedAt: "2026-01-01", arrivedAt: "2026-01-02" } };
    storage.set("siwes-platform-fictional-demo-v1", JSON.stringify(v2Accepted));
    expect(loadDemoState().placement.status).toBe("none");
    expect(loadDemoState().retiredPlacementRequests?.[0]).toMatchObject({ status: "accepted", location: { label: "Enugu", address: "Independence Layout, Enugu" }, acceptedAt: "2026-01-02", declinedWorkplaceIds: [] });
    storage.set("siwes-platform-fictional-demo-v1", "{broken");
    expect(loadDemoState().placement.status).toBe("none");
    vi.unstubAllGlobals();
  });
});

describe("daily entry length fits the printed logbook box", () => {
  it("accepts up to 500 characters and refuses longer entries", () => {
    const state = activePlacement();
    const fits = reduceDemo(state, { type: "SAVE_ENTRY", date: "2026-01-05", summary: "a".repeat(500), skills: "" });
    expect(fits.entries[0].summary).toHaveLength(500);
    expect(reduceDemo(state, { type: "SAVE_ENTRY", date: "2026-01-05", summary: "a".repeat(501), skills: "" })).toBe(state);
    // Surrounding spaces are trimmed before counting.
    expect(reduceDemo(state, { type: "SAVE_ENTRY", date: "2026-01-05", summary: `  ${"a".repeat(500)}  `, skills: "" }).entries[0].summary).toHaveLength(500);
  });
});
