import { describe, expect, it, vi } from "vitest";
import { initialDemoState, loadDemoState, missingEvidenceWeeks, reduceDemo, saveDemoState, studentAnnouncements, type DemoState } from "./demo";

function activePlacement(): DemoState {
  let state = initialDemoState();
  state = reduceDemo(state, { type: "SELECT_TRAINING_CENTER", workplaceId: "enugu-tech" });
  state = reduceDemo(state, { type: "ACCEPT_TRAINING_CENTER" });
  state = reduceDemo(state, { type: "SELECT_LOCATION", label: "Enugu branch", address: "Independence Layout, Enugu" });
  return reduceDemo(state, { type: "CONFIRM_TRAINING" });
}

function completedPlacement(): DemoState {
  let state = activePlacement();
  state = reduceDemo(state, { type: "SAVE_ENTRY", date: "2026-01-05", summary: "Worked on cabling", skills: "Networking" });
  state = reduceDemo(state, { type: "SUBMIT_ENTRY", date: "2026-01-05" });
  state = reduceDemo(state, { type: "REVIEW_ENTRY", date: "2026-01-05", status: "approved" });
  state = reduceDemo(state, { type: "REVIEW_WEEK", weekStart: "2026-01-05", status: "approved" });
  return reduceDemo(state, { type: "MARK_COMPLETE", report: "Completed logbook and report" });
}

describe("fictional SIWES presentation state", () => {
  it("requires a course related desired centre, business acceptance, branch, then supervisor confirmation", () => {
    const first = initialDemoState();
    expect(reduceDemo(first, { type: "SELECT_LOCATION", label: "Branch", address: "Street" })).toBe(first);
    expect(reduceDemo(first, { type: "CONFIRM_TRAINING" })).toBe(first);
    expect(reduceDemo(first, { type: "SELECT_TRAINING_CENTER", workplaceId: "unknown" })).toBe(first);
    const unrelated = { ...first, workplaces: [{ ...first.workplaces[0], relatedCourses: ["Fine Art"] }, ...first.workplaces.slice(1)] };
    expect(reduceDemo(unrelated, { type: "SELECT_TRAINING_CENTER", workplaceId: "enugu-tech" })).toBe(unrelated);
    const selected = reduceDemo(first, { type: "SELECT_TRAINING_CENTER", workplaceId: "enugu-tech", date: "2026-01-01" });
    expect(selected.placement).toMatchObject({ status: "desired", workplaceId: "enugu-tech", location: null, selectedAt: "2026-01-01" });
    expect(reduceDemo(selected, { type: "SELECT_TRAINING_CENTER", workplaceId: "lagos-fintech" })).toBe(selected);
    expect(reduceDemo(selected, { type: "CONFIRM_TRAINING" })).toBe(selected);
    expect(reduceDemo(selected, { type: "SELECT_LOCATION", label: "Enugu branch", address: "Street" })).toBe(selected);
    const accepted = reduceDemo(selected, { type: "ACCEPT_TRAINING_CENTER", date: "2026-01-02" });
    expect(accepted.placement).toMatchObject({ status: "accepted", acceptedAt: "2026-01-02", location: null });
    expect(reduceDemo(accepted, { type: "CONFIRM_TRAINING" })).toBe(accepted);
    expect(reduceDemo(accepted, { type: "SELECT_LOCATION", label: " ", address: "Street" })).toBe(accepted);
    expect(reduceDemo(accepted, { type: "SELECT_LOCATION", label: "Branch", address: " " })).toBe(accepted);
    const located = reduceDemo(accepted, { type: "SELECT_LOCATION", label: "  Enugu branch  ", address: "  Independence Layout, Enugu  ", date: "2026-01-02" });
    expect(located.placement).toMatchObject({ status: "accepted", location: { label: "Enugu branch", address: "Independence Layout, Enugu" } });
    const active = reduceDemo(located, { type: "CONFIRM_TRAINING", date: "2026-01-03" });
    expect(active.placement).toMatchObject({ status: "active", confirmedAt: "2026-01-03" });
    expect(reduceDemo(active, { type: "CONFIRM_TRAINING" })).toBe(active);
    expect(first.workplaces.every((workplace) => workplace.label === "Demo listing")).toBe(true);
  });

  it("lets a business decline an unavailable centre so the student can select another", () => {
    const first = initialDemoState();
    const desired = reduceDemo(first, { type: "SELECT_TRAINING_CENTER", workplaceId: "enugu-tech" });
    const declined = reduceDemo(desired, { type: "DECLINE_TRAINING_CENTER" });
    expect(declined.placement).toMatchObject({ status: "none", workplaceId: null, declinedWorkplaceIds: ["enugu-tech"] });
    expect(reduceDemo(declined, { type: "SELECT_TRAINING_CENTER", workplaceId: "enugu-tech" })).toBe(declined);
    expect(reduceDemo(declined, { type: "SELECT_TRAINING_CENTER", workplaceId: "lagos-fintech" }).placement.status).toBe("desired");
    expect(reduceDemo(declined, { type: "DECLINE_TRAINING_CENTER" })).toBe(declined);
  });

  it("lets a student change centers without deleting earlier work", () => {
    let state = activePlacement();
    state = reduceDemo(state, { type: "SAVE_ENTRY", date: "2026-01-05", summary: "Configured a switch", skills: "Networking" });
    state = reduceDemo(state, { type: "SUBMIT_ENTRY", date: "2026-01-05" });
    const changed = reduceDemo(state, { type: "CHANGE_TRAINING_CENTER", date: "2026-01-12" });
    expect(changed.placement.status).toBe("none");
    expect(changed.centerHistory?.[0]).toMatchObject({ workplaceId: "enugu-tech", location: { label: "Enugu branch" }, endedAt: "2026-01-12" });
    expect(changed.entries).toEqual(state.entries);
    expect(changed.checkIns).toEqual(state.checkIns);
    expect(reduceDemo(changed, { type: "SELECT_TRAINING_CENTER", workplaceId: "lagos-fintech" }).placement.status).toBe("desired");
  });

  it("limits work descriptions and lets a disputed arrival time be corrected", () => {
    const active = activePlacement();
    expect(reduceDemo(active, { type: "SAVE_ENTRY", date: "2026-01-05", summary: "x".repeat(801), skills: "" })).toBe(active);
    const draft = reduceDemo(active, { type: "SAVE_ENTRY", date: "2026-01-05", summary: "Configured a switch", skills: "Networking" });
    expect(reduceDemo(draft, { type: "SUBMIT_ENTRY", date: "2026-01-05", time: "25:99" })).toBe(draft);
    const submitted = reduceDemo(draft, { type: "SUBMIT_ENTRY", date: "2026-01-05", time: "08:35" });
    expect(submitted.checkIns[0]).toMatchObject({ time: "08:35", status: "pending" });
    const disputed = reduceDemo(submitted, { type: "CONFIRM_CHECKIN", date: "2026-01-05", status: "disputed", note: "Student not on site yet" });
    expect(reduceDemo(disputed, { type: "RETRY_CHECKIN", date: "2026-01-05", time: "bad" })).toBe(disputed);
    const retried = reduceDemo(disputed, { type: "RETRY_CHECKIN", date: "2026-01-05", time: "09:20" });
    expect(retried.checkIns[0]).toMatchObject({ time: "09:20", status: "pending" });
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
    expect(reduceDemo(approved, { type: "REVIEW_WEEK", weekStart: date, status: "approved" }).weeklyReviews[0].status).toBe("approved");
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
    state = reduceDemo(state, { type: "REVIEW_WEEK", weekStart: "2026-01-05", status: "approved" });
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
    expect(loadDemoState().version).toBe(4);
    const v1Active = { ...state, version: 1, placement: { workplaceId: "enugu-tech", status: "active", requestedAt: "2026-01-01", approvedAt: "2026-01-02", confirmedAt: "2026-01-03" } };
    storage.set("siwes-platform-fictional-demo-v1", JSON.stringify(v1Active));
    expect(loadDemoState().placement).toMatchObject({ status: "active", location: { label: "Enugu", address: "Independence Layout, Enugu" }, selectedAt: "2026-01-01", acceptedAt: "2026-01-02", confirmedAt: "2026-01-03" });
    const v1Approved = { ...v1Active, placement: { workplaceId: "enugu-tech", status: "institution_approved", requestedAt: "2026-01-01", approvedAt: "2026-01-02" } };
    storage.set("siwes-platform-fictional-demo-v1", JSON.stringify(v1Approved));
    expect(loadDemoState().placement).toMatchObject({ status: "desired", location: null, selectedAt: "2026-01-01" });
    storage.set("siwes-platform-fictional-demo-v1", JSON.stringify({ ...v1Active, placement: { workplaceId: "enugu-tech", status: "requested", requestedAt: "2026-01-01" } }));
    expect(loadDemoState().placement.status).toBe("desired");
    storage.set("siwes-platform-fictional-demo-v1", JSON.stringify({ ...v1Active, placement: { workplaceId: null, status: "none" } }));
    expect(loadDemoState().placement).toMatchObject({ status: "none", workplaceId: null, location: null });
    storage.set("siwes-platform-fictional-demo-v1", JSON.stringify({ ...state, placement: { workplaceId: "enugu-tech", status: "active", location: null } }));
    expect(loadDemoState().placement.status).toBe("none");
    const v2Accepted = { ...state, version: 2, placement: { workplaceId: "enugu-tech", status: "arrived", location: { label: "Enugu", address: "Independence Layout, Enugu" }, selectedAt: "2026-01-01", arrivedAt: "2026-01-02" } };
    storage.set("siwes-platform-fictional-demo-v1", JSON.stringify(v2Accepted));
    expect(loadDemoState().placement).toMatchObject({ status: "accepted", location: { label: "Enugu", address: "Independence Layout, Enugu" }, acceptedAt: "2026-01-02", declinedWorkplaceIds: [] });
    storage.set("siwes-platform-fictional-demo-v1", "{broken");
    expect(loadDemoState().placement.status).toBe("none");
    vi.unstubAllGlobals();
  });
});
