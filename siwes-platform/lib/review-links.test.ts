import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { initialAccountContractState } from "./account-contract";
import { initialDemoState, reduceDemo, type DemoState } from "./demo";
import { acceptSupervisionCode, createSupervisionCode, hashSupervisionCode, type SupervisionTerms } from "./supervision";
import {
  approveWeekByLink, hashReviewToken, issueWeeklyDigest, normalizeNigerianPhone, nudgeSupervisor, openReviewLink,
  pendingReviewWeeks, returnWeekByLink, runReviewSchedule, saveSupervisorContact, supervisorContact, waitingOn, type ReviewLinkState,
} from "./review-links";
import { buildReviewTemplatePayload, sendReviewTemplate, whatsAppConfigFromEnv } from "./whatsapp";

const ACCEPTED_AT = new Date("2026-10-01T09:00:00Z");
const SAT = new Date("2026-01-10T09:00:00Z");
const STUDENT = "amara@example.test";
const SUPERVISOR = "enugu-sup@example.test";
const SIGNATURE = "data:image/png;base64,aGVsbG8=";
const TERMS: SupervisionTerms = { businessId: "coal-city", siteId: "branch-enugu", supervisorEmail: SUPERVISOR, periodStart: "2026-01-05", periodEnd: "2026-03-31", scheduledDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], consent: true };
const days = (ms: number) => new Date(SAT.getTime() + ms * 24 * 3600 * 1000);
type S = DemoState & ReviewLinkState;

async function weekReady() {
  const contract = initialAccountContractState();
  const issued = await createSupervisionCode(initialDemoState(), contract, STUDENT, TERMS, ACCEPTED_AT);
  let state = acceptSupervisionCode(issued.state, contract, SUPERVISOR, await hashSupervisionCode(issued.code!), ACCEPTED_AT).state;
  for (const [date, summary] of [["2026-01-05", "Set up the office network switch"], ["2026-01-06", "Terminated Cat6 cables"]]) {
    state = reduceDemo(state, { type: "SAVE_ENTRY", date, summary, skills: "Networking" });
    state = reduceDemo(state, { type: "SUBMIT_ENTRY", date });
  }
  state = saveSupervisorContact(state, { email: SUPERVISOR, name: "Enugu Supervisor", phone: "0803 123 4567" }).state;
  return { state, contract };
}
async function linked() {
  const ready = await weekReady();
  const digest = await issueWeeklyDigest(ready.state, ready.contract, SUPERVISOR, SAT);
  expect(digest.ok).toBe(true);
  return { ...ready, state: digest.state, token: digest.token!, digest };
}

describe("supervisor weekly review by WhatsApp link", () => {
  beforeEach(() => {
    vi.stubGlobal("crypto", webcrypto);
    vi.stubGlobal("window", { localStorage: { getItem: () => null, setItem: () => undefined } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("normalizes Nigerian mobile numbers and rejects others", () => {
    expect(normalizeNigerianPhone("0803 123 4567")).toBe("+2348031234567");
    expect(normalizeNigerianPhone("+234 (0)803") ).toBe("");
    expect(normalizeNigerianPhone("2349051234567")).toBe("+2349051234567");
    expect(normalizeNigerianPhone("+447700900123")).toBe("");
    expect(saveSupervisorContact(initialDemoState(), { email: SUPERVISOR, name: "C", phone: "12345" }).ok).toBe(false);
  });

  it("sends one message per supervisor, stores only the token digest and supersedes older links", async () => {
    const { state, contract, token, digest } = await linked();
    const s = state as S;
    expect(s.reviewLinks).toHaveLength(1);
    expect(s.reviewLinks![0].tokenHash).toBe(await hashReviewToken(token));
    expect(JSON.stringify(s.reviewLinks)).not.toContain(token);
    expect(digest.message!.body).toContain("Amara Okafor");
    expect(digest.message!.body).not.toContain("Cat6");
    const again = await issueWeeklyDigest(state, contract, SUPERVISOR, days(1));
    expect((again.state as S).reviewLinks!.map((link) => link.status)).toEqual(["open", "superseded"]);
    expect((await openReviewLink(again.state, contract, token, days(1))).ok).toBe(false);
  });

  it("does not list weeks for someone who is not the student's authorised supervisor", async () => {
    const { state, contract } = await weekReady();
    expect(pendingReviewWeeks(state, contract, SUPERVISOR, "2026-01-10")).toHaveLength(1);
    expect(pendingReviewWeeks(state, contract, "supervisor@example.test", "2026-01-10")).toHaveLength(0);
    expect(pendingReviewWeeks(state, contract, STUDENT, "2026-01-10")).toHaveLength(0);
  });

  it("opening the link is read-only and shows the student's own words", async () => {
    const { state, contract, token } = await linked();
    const opened = await openReviewLink(state, contract, token, days(1));
    expect(opened.state).toBe(state);
    expect(opened.view!.weeks[0].days.map((day) => day.summary)).toEqual(["Set up the office network switch", "Terminated Cat6 cables"]);
    expect((await openReviewLink(state, contract, "x".repeat(43), days(1))).ok).toBe(false);
  });

  it("approves a week in one explicit action: attendance, entries, remark, signature and real date", async () => {
    const { state, contract, token } = await linked();
    const view = (await openReviewLink(state, contract, token, days(1))).view!;
    expect((await approveWeekByLink(state, contract, token, { weekKey: view.weeks[0].key, remark: "Good", signature: undefined }, days(1))).ok).toBe(false);
    const result = await approveWeekByLink(state, contract, token, { weekKey: view.weeks[0].key, remark: "Good progress this week.", signature: SIGNATURE, rememberSignature: true, absentDates: ["2026-01-06"] }, days(1));
    expect(result.ok).toBe(true);
    const next = result.state as S;
    expect(next.weeklyReviews[0]).toMatchObject({ weekStart: "2026-01-05", status: "approved", feedback: "Good progress this week.", supervisorName: "Enugu Supervisor", signature: SIGNATURE, reviewedAt: "2026-01-11" });
    expect(next.entries.every((entry) => entry.status === "approved")).toBe(true);
    expect(next.checkIns.find((check) => check.date === "2026-01-05")?.status).toBe("confirmed");
    expect(next.checkIns.find((check) => check.date === "2026-01-06")?.status).toBe("disputed");
    expect(next.reviewLinks![0].status).toBe("closed");
    expect(supervisorContact(next, SUPERVISOR)?.savedSignature).toBe(SIGNATURE);
    expect((await openReviewLink(next, contract, token, days(1))).ok).toBe(false);
    expect((await approveWeekByLink(next, contract, token, { weekKey: view.weeks[0].key, remark: "Again", signature: SIGNATURE }, days(1))).ok).toBe(false);
  });

  it("uses a remembered signature only when the supervisor taps approve", async () => {
    const ready = await linked();
    const remembered = { ...(ready.state as S), supervisorContacts: (ready.state as S).supervisorContacts!.map((contact) => ({ ...contact, savedSignature: SIGNATURE })) } as DemoState;
    const view = (await openReviewLink(remembered, ready.contract, ready.token, days(1))).view!;
    expect(view.savedSignature).toBe(SIGNATURE);
    expect((remembered as S).weeklyReviews).toHaveLength(0);
    expect((await approveWeekByLink(remembered, ready.contract, ready.token, { weekKey: view.weeks[0].key, remark: "Satisfactory work." }, days(1))).ok).toBe(true);
  });

  it("re-checks authority at the moment of approval", async () => {
    const { state, contract, token } = await linked();
    const key = (await openReviewLink(state, contract, token, days(1))).view!.weeks[0].key;
    const removed = { ...contract, memberships: contract.memberships.map((member) => member.userEmail === SUPERVISOR ? { ...member, active: false } : member) };
    expect((await approveWeekByLink(state, removed, token, { weekKey: key, remark: "Good progress", signature: SIGNATURE }, days(1))).ok).toBe(false);
  });

  it("returns a week with a reason and the next digest picks it up after resubmission", async () => {
    const { state, contract, token } = await linked();
    const key = (await openReviewLink(state, contract, token, days(1))).view!.weeks[0].key;
    expect((await returnWeekByLink(state, contract, token, key, "no", days(1))).ok).toBe(false);
    const returned = await returnWeekByLink(state, contract, token, key, "Describe the tools you used on Tuesday.", days(1));
    expect(returned.ok).toBe(true);
    expect(returned.state.entries.every((entry) => entry.status === "needs_changes" && entry.feedback === "Describe the tools you used on Tuesday.")).toBe(true);
    expect(returned.state.weeklyReviews).toHaveLength(0);
    expect(pendingReviewWeeks(returned.state, contract, SUPERVISOR, "2026-01-12")).toHaveLength(0);
    let fixed = reduceDemo(returned.state, { type: "SAVE_ENTRY", date: "2026-01-06", summary: "Terminated Cat6 cables with a crimping tool", skills: "Crimping" });
    fixed = reduceDemo(fixed, { type: "SUBMIT_ENTRY", date: "2026-01-06" });
    fixed = reduceDemo(fixed, { type: "SAVE_ENTRY", date: "2026-01-05", summary: "Set up the office network switch", skills: "Networking" });
    fixed = reduceDemo(fixed, { type: "SUBMIT_ENTRY", date: "2026-01-05" });
    expect(pendingReviewWeeks(fixed, contract, SUPERVISOR, "2026-01-12")).toHaveLength(1);
  });

  it("blocks approval while the student has a draft in the week", async () => {
    const ready = await weekReady();
    const withDraft = reduceDemo(ready.state, { type: "SAVE_ENTRY", date: "2026-01-07", summary: "Unfinished note", skills: "" });
    const digest = await issueWeeklyDigest(withDraft, ready.contract, SUPERVISOR, SAT);
    const view = (await openReviewLink(digest.state, ready.contract, digest.token!, days(1))).view!;
    expect(view.weeks[0].ready).toBe(false);
    expect((await approveWeekByLink(digest.state, ready.contract, digest.token!, { weekKey: view.weeks[0].key, remark: "Good progress", signature: SIGNATURE }, days(1))).ok).toBe(false);
  });

  it("reminds on day 3 and 5 with a fresh token, then escalates to the desk on day 7", async () => {
    const { state, token } = await linked();
    expect((await runReviewSchedule(state, days(2))).state).toEqual(state);
    const first = await runReviewSchedule(state, days(3));
    expect(first.message?.kind).toBe("reminder");
    const s1 = first.state as S;
    expect(s1.reviewLinks![0].remindersSent).toBe(1);
    expect(s1.reviewLinks![0].tokenHash).not.toBe(await hashReviewToken(token));
    expect((await runReviewSchedule(s1, days(4))).state).toEqual(s1);
    const second = await runReviewSchedule(s1, days(5));
    expect((second.state as S).reviewLinks![0].remindersSent).toBe(2);
    const desk = await runReviewSchedule(second.state, days(7));
    expect(desk.message?.kind).toBe("desk_escalation");
    expect(desk.message?.body).toContain("+2348031234567");
    expect((desk.state as S).reviewLinks![0].status).toBe("expired");
    expect((await runReviewSchedule(desk.state, days(8))).message).toBeUndefined();
  });

  it("lets the student nudge once per 24 hours and shows who they are waiting on", async () => {
    const { state, contract } = await weekReady();
    expect(waitingOn(state, SAT)).toMatchObject({ supervisorEmail: SUPERVISOR, supervisorName: "Enugu Supervisor", weekStart: "2026-01-05", weeks: 1 });
    expect((await nudgeSupervisor(state, contract, "someone@example.test", SAT)).ok).toBe(false);
    const nudged = await nudgeSupervisor(state, contract, STUDENT, SAT);
    expect(nudged.ok).toBe(true);
    expect(nudged.message?.kind).toBe("student_nudge");
    expect(waitingOn(nudged.state, days(0.5))?.canNudgeAt).toBeDefined();
    expect((await nudgeSupervisor(nudged.state, contract, STUDENT, days(0.5))).ok).toBe(false);
    const later = await nudgeSupervisor(nudged.state, contract, STUDENT, days(1.1));
    expect(later.ok).toBe(true);
    expect((later.state as S).reviewLinks).toHaveLength(1);
  });
});

describe("WhatsApp Cloud API sender", () => {
  const input = { to: "+2348031234567", supervisorFirstName: "Chidinma", weekCount: 2, expiresOn: "17 Jan", token: "A".repeat(43) };

  it("puts the token only in the URL button parameter", () => {
    const payload = buildReviewTemplatePayload(input);
    expect(payload.to).toBe("2348031234567");
    expect(payload.template.components[1]).toMatchObject({ type: "button", sub_type: "url", parameters: [{ text: input.token }] });
    expect(JSON.stringify(payload.template.components[0])).not.toContain(input.token);
    expect(() => buildReviewTemplatePayload({ ...input, to: "08031234567" })).toThrow();
  });

  it("reads config from env and never echoes the token on failure", async () => {
    expect(whatsAppConfigFromEnv({})).toBeNull();
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ error: { message: "Template not approved" } }), { status: 400 }));
    const result = await sendReviewTemplate({ accessToken: "t", phoneNumberId: "123", fetchImpl }, input);
    expect(result).toEqual({ ok: false, error: "WhatsApp send failed (400): Template not approved" });
    const ok = await sendReviewTemplate({ accessToken: "t", phoneNumberId: "123", fetchImpl: vi.fn(async () => new Response(JSON.stringify({ messages: [{ id: "wamid.1" }] }), { status: 200 })) }, input);
    expect(ok).toEqual({ ok: true, messageId: "wamid.1" });
  });
});
