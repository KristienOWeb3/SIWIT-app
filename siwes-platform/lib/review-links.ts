/**
 * Supervisor weekly review by link (WhatsApp / SMS).
 *
 * One message per supervisor per week. The message carries a signed, expiring link that opens a
 * review page for every student week waiting on that supervisor. No login is needed to read or to
 * approve a week; every approval is still an explicit tap with the supervisor's own remark and
 * signature, and authority is re-checked at the moment of use.
 *
 * Fictional browser-local prototype: the outbox below stands in for the supervisor's phone, which is
 * why it holds the message text. In production the raw token exists only inside the provider message
 * (see lib/whatsapp.ts); the database keeps the SHA-256 digest and nothing else.
 */
import type { AccountContractState } from "./account-contract";
import { reduceDemo, type DemoState } from "./demo";
import { canSupervisorReviewDate, placementForWorkDate } from "./supervision";

export const REVIEW_LINK_LIFETIME_DAYS = 7;
export const FIRST_REMINDER_DAYS = 3;
export const SECOND_REMINDER_DAYS = 5;
export const NUDGE_COOLDOWN_HOURS = 24;
const DAY_MS = 24 * 60 * 60 * 1000;
const UNAVAILABLE = "This review link is no longer valid. A new link is sent with the next weekly reminder.";

export type ReviewChannel = "whatsapp" | "sms";

export interface SupervisorContact {
  email: string;
  name: string;
  /** E.164, e.g. +2348031234567 */
  phone: string;
  channel: ReviewChannel;
  /** Drawn once by the supervisor; applied only when they tap Approve on a specific week. */
  savedSignature?: string;
  signatureSavedAt?: string;
}

export interface ReviewLinkItem {
  studentEmail: string;
  studentName: string;
  assignmentId: string;
  weekStart: string;
  decision?: "approved" | "returned";
  decidedAt?: string;
}

export interface ReviewLink {
  id: string;
  tokenHash: string;
  supervisorEmail: string;
  items: ReviewLinkItem[];
  issuedAt: string;
  expiresAt: string;
  status: "open" | "closed" | "superseded" | "expired";
  remindersSent: number;
  lastSentAt: string;
  escalatedAt?: string;
}

export type OutboundKind = "weekly_digest" | "reminder" | "student_nudge" | "desk_escalation";

export interface OutboundMessage {
  id: string;
  kind: OutboundKind;
  to: string;
  channel: ReviewChannel | "desk";
  createdAt: string;
  body: string;
  /** Demo only: the path the supervisor would open from the message. */
  reviewPath?: string;
  linkId?: string;
}

export interface ReviewNudge { studentEmail: string; at: string }

export interface ReviewLinkState {
  supervisorContacts?: SupervisorContact[];
  reviewLinks?: ReviewLink[];
  reviewOutbox?: OutboundMessage[];
  reviewNudges?: ReviewNudge[];
}

export interface ReviewWeekDay { date: string; summary: string; skills: string; entryStatus: string; attendance?: "pending" | "confirmed" | "disputed" }
export interface ReviewWeekView {
  key: string;
  studentEmail: string;
  studentName: string;
  institution: string;
  course: string;
  businessName: string;
  assignmentId: string;
  weekStart: string;
  weekEnding: string;
  days: ReviewWeekDay[];
  decision?: ReviewLinkItem["decision"];
  decidedAt?: string;
  /** False when the student still has drafts or returned entries this week. */
  ready: boolean;
  blockedReason?: string;
}
export interface ReviewLinkView {
  linkId: string;
  supervisorEmail: string;
  supervisorName: string;
  expiresAt: string;
  savedSignature?: string;
  weeks: ReviewWeekView[];
}

export interface ReviewResult { ok: boolean; state: DemoState; error?: string; token?: string; message?: OutboundMessage; view?: ReviewLinkView }

type S = DemoState & ReviewLinkState;

const email = (value: string) => value.trim().toLowerCase();
const iso = (now: Date) => now.toISOString();
function lagosDate(now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
function addDays(date: string, count: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + count);
  return value.toISOString().slice(0, 10);
}
function mondayOf(date: string) {
  const value = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(value.getTime())) return "";
  return addDays(date, -((value.getUTCDay() + 6) % 7));
}
function prettyDate(date: string) {
  const value = new Date(`${date}T12:00:00Z`);
  return Number.isNaN(value.getTime()) ? date : value.toLocaleDateString("en-NG", { day: "numeric", month: "short", timeZone: "UTC" });
}
function firstName(name: string) { return name.trim().split(/\s+/)[0] || "Supervisor"; }

/** Accepts 0803…, 234803… or +234803… and returns +234XXXXXXXXXX, or "" when it is not a Nigerian mobile number. */
export function normalizeNigerianPhone(raw: string): string {
  const digits = raw.replace(/[\s()-]/g, "");
  const local = /^\+?234([789][01]\d{8})$/.exec(digits)?.[1] ?? /^0([789][01]\d{8})$/.exec(digits)?.[1];
  return local ? `+234${local}` : "";
}

export function generateReviewToken(): string {
  if (typeof globalThis.crypto?.getRandomValues !== "function") throw new Error("Secure random generation is unavailable.");
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function hashReviewToken(token: string): Promise<string> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return "";
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function reviewPath(token: string) { return `/review/${token}`; }

export function saveSupervisorContact(state: DemoState, contact: { email: string; name: string; phone: string; channel?: ReviewChannel }): ReviewResult {
  const s = state as S;
  const phone = normalizeNigerianPhone(contact.phone);
  const address = email(contact.email);
  if (!phone) return { ok: false, state, error: "Enter a Nigerian mobile number, for example 0803 123 4567." };
  if (!address || !contact.name.trim()) return { ok: false, state, error: "A named supervisor account is required." };
  const existing = s.supervisorContacts?.find((item) => item.email === address);
  const next: SupervisorContact = { ...existing, email: address, name: contact.name.trim(), phone, channel: contact.channel ?? existing?.channel ?? "whatsapp" };
  return { ok: true, state: { ...s, supervisorContacts: [next, ...(s.supervisorContacts ?? []).filter((item) => item.email !== address)] } as DemoState };
}

export function supervisorContact(state: DemoState, supervisorEmail: string) {
  return (state as S).supervisorContacts?.find((item) => item.email === email(supervisorEmail));
}

function weekDates(state: DemoState, weekStart: string, assignmentId: string) {
  const end = addDays(weekStart, 7);
  return state.entries.filter((entry) => entry.date >= weekStart && entry.date < end && (entry.assignmentId ?? placementForWorkDate(state, entry.date)?.id) === assignmentId);
}

/** Student weeks with submitted work, no weekly sign-off yet, that this supervisor is currently authorised to review. */
export function pendingReviewWeeks(state: DemoState, contract: AccountContractState, supervisorEmail: string, today: string): ReviewLinkItem[] {
  const actor = email(supervisorEmail);
  const seen = new Map<string, ReviewLinkItem>();
  for (const entry of state.entries) {
    if (entry.status !== "submitted" && entry.status !== "approved") continue;
    const weekStart = mondayOf(entry.date);
    if (!weekStart || weekStart > today) continue;
    const assignmentId = entry.assignmentId ?? placementForWorkDate(state, entry.date)?.id;
    if (!assignmentId) continue;
    const key = `${weekStart}|${assignmentId}`;
    if (seen.has(key) || state.weeklyReviews.some((review) => review.weekStart === weekStart && review.assignmentId === assignmentId)) continue;
    const dates = weekDates(state, weekStart, assignmentId).filter((item) => item.status !== "draft").map((item) => item.date);
    if (!dates.length || !dates.every((date) => canSupervisorReviewDate(state, contract, actor, date))) continue;
    seen.set(key, { studentEmail: email(state.student.email), studentName: state.student.name, assignmentId, weekStart });
  }
  return [...seen.values()].sort((a, b) => a.weekStart.localeCompare(b.weekStart));
}

function composeMessage(kind: OutboundKind, contact: SupervisorContact, items: ReviewLinkItem[], path: string, expiresAt: string): string {
  const open = items.filter((item) => !item.decision);
  const people = [...new Set(open.map((item) => item.studentName))];
  const list = open.slice(0, 3).map((item) => `${item.studentName} (week of ${prettyDate(item.weekStart)})`).join(", ") + (open.length > 3 ? ` and ${open.length - 3} more` : "");
  const expiry = prettyDate(lagosDate(new Date(expiresAt)));
  const lead = kind === "weekly_digest" ? `Hello ${firstName(contact.name)}, ${open.length} student week${open.length === 1 ? " is" : "s are"} ready for your review: ${list}.`
    : kind === "student_nudge" ? `Hello ${firstName(contact.name)}, ${people.join(", ")} asked for a review of ${list}.`
      : `Reminder: ${open.length} student week${open.length === 1 ? " is" : "s are"} still waiting for your review: ${list}.`;
  return `SIWIT: ${lead} Review and sign here: https://app.siwit.com.ng${path} (link expires ${expiry}). Reply STOP to stop these messages.`;
}

function newLinkId(state: S, now: Date) { return `review-${now.getTime().toString(36)}-${(state.reviewLinks?.length ?? 0) + 1}`; }

/**
 * Saturday digest for one supervisor. Any earlier open link for that supervisor is superseded so only
 * one live link exists per supervisor. Returns the raw token once; only its digest is stored.
 */
export async function issueWeeklyDigest(state: DemoState, contract: AccountContractState, supervisorEmail: string, now = new Date(), kind: OutboundKind = "weekly_digest"): Promise<ReviewResult> {
  const s = state as S;
  const contact = supervisorContact(state, supervisorEmail);
  if (!contact) return { ok: false, state, error: "Add the supervisor's WhatsApp number first." };
  const items = pendingReviewWeeks(state, contract, contact.email, lagosDate(now));
  if (!items.length) return { ok: false, state, error: "No student weeks are waiting for this supervisor." };
  const token = generateReviewToken();
  const tokenHash = await hashReviewToken(token);
  const expiresAt = iso(new Date(now.getTime() + REVIEW_LINK_LIFETIME_DAYS * DAY_MS));
  const link: ReviewLink = { id: newLinkId(s, now), tokenHash, supervisorEmail: contact.email, items, issuedAt: iso(now), expiresAt, status: "open", remindersSent: 0, lastSentAt: iso(now) };
  const message: OutboundMessage = { id: `msg-${link.id}`, kind, to: contact.phone, channel: contact.channel, createdAt: iso(now), body: composeMessage(kind, contact, items, reviewPath(token), expiresAt), reviewPath: reviewPath(token), linkId: link.id };
  const links = (s.reviewLinks ?? []).map((item) => item.supervisorEmail === contact.email && item.status === "open" ? { ...item, status: "superseded" as const } : item);
  return { ok: true, token, message, state: { ...s, reviewLinks: [link, ...links], reviewOutbox: [message, ...(s.reviewOutbox ?? [])] } as DemoState };
}

/** Re-sends an open link with a fresh token. The previous token stops working immediately. */
async function rotateAndSend(state: S, link: ReviewLink, kind: OutboundKind, now: Date): Promise<ReviewResult> {
  const contact = supervisorContact(state, link.supervisorEmail);
  if (!contact) return { ok: false, state, error: "The supervisor has no WhatsApp number on file." };
  const token = generateReviewToken();
  const tokenHash = await hashReviewToken(token);
  const updated: ReviewLink = { ...link, tokenHash, lastSentAt: iso(now), remindersSent: kind === "reminder" ? link.remindersSent + 1 : link.remindersSent };
  const message: OutboundMessage = { id: `msg-${link.id}-${now.getTime().toString(36)}`, kind, to: contact.phone, channel: contact.channel, createdAt: iso(now), body: composeMessage(kind, contact, link.items, reviewPath(token), link.expiresAt), reviewPath: reviewPath(token), linkId: link.id };
  return { ok: true, token, message, state: { ...state, reviewLinks: (state.reviewLinks ?? []).map((item) => item.id === link.id ? updated : item), reviewOutbox: [message, ...(state.reviewOutbox ?? [])] } as DemoState };
}

/**
 * Run on a schedule (hourly in production). Day 3: reminder. Day 5: second reminder.
 * Day 7: the link expires and the SIWIT desk gets a call task. Nothing here approves anything.
 */
export async function runReviewSchedule(state: DemoState, now = new Date()): Promise<ReviewResult> {
  let s = state as S;
  const messages: OutboundMessage[] = [];
  for (const link of s.reviewLinks ?? []) {
    if (link.status !== "open") continue;
    const age = (now.getTime() - new Date(link.issuedAt).getTime()) / DAY_MS;
    if (now.getTime() >= new Date(link.expiresAt).getTime()) {
      const contact = supervisorContact(s, link.supervisorEmail);
      const open = link.items.filter((item) => !item.decision);
      const desk: OutboundMessage = { id: `desk-${link.id}`, kind: "desk_escalation", to: "SIWIT placement desk", channel: "desk", createdAt: iso(now), linkId: link.id,
        body: `Call ${contact?.name ?? link.supervisorEmail} (${contact?.phone ?? "no number"}): ${open.length} week${open.length === 1 ? "" : "s"} unreviewed for ${REVIEW_LINK_LIFETIME_DAYS} days — ${open.map((item) => `${item.studentName}, week of ${prettyDate(item.weekStart)}`).join("; ")}.` };
      s = { ...s, reviewLinks: (s.reviewLinks ?? []).map((item) => item.id === link.id ? { ...item, status: "expired" as const, escalatedAt: iso(now) } : item), reviewOutbox: [desk, ...(s.reviewOutbox ?? [])] };
      messages.push(desk);
      continue;
    }
    const due = link.remindersSent === 0 && age >= FIRST_REMINDER_DAYS || link.remindersSent === 1 && age >= SECOND_REMINDER_DAYS;
    if (!due) continue;
    const result = await rotateAndSend(s, link, "reminder", now);
    if (result.ok) { s = result.state as S; if (result.message) messages.push(result.message); }
  }
  return { ok: true, state: s as DemoState, message: messages[0] };
}

/** Student presses "Nudge". Limited to once per 24 hours; re-sends the open link or issues a new one. */
export async function nudgeSupervisor(state: DemoState, contract: AccountContractState, studentEmail: string, now = new Date()): Promise<ReviewResult> {
  const s = state as S;
  const student = email(studentEmail);
  if (student !== email(state.student.email)) return { ok: false, state, error: "Only the student can send this reminder." };
  const last = (s.reviewNudges ?? []).filter((item) => item.studentEmail === student).map((item) => new Date(item.at).getTime()).sort((a, b) => b - a)[0];
  if (last && now.getTime() - last < NUDGE_COOLDOWN_HOURS * 60 * 60 * 1000) return { ok: false, state, error: "You already sent a reminder in the last 24 hours. Your supervisor also gets automatic reminders." };
  const supervisor = waitingOn(state, now)?.supervisorEmail;
  if (!supervisor) return { ok: false, state, error: "Nothing is waiting for your supervisor's review." };
  const open = (s.reviewLinks ?? []).find((item) => item.status === "open" && item.supervisorEmail === supervisor && new Date(item.expiresAt).getTime() > now.getTime());
  const sent = open ? await rotateAndSend(s, open, "student_nudge", now) : await issueWeeklyDigest(state, contract, supervisor, now, "student_nudge");
  if (!sent.ok) return sent;
  return { ...sent, state: { ...(sent.state as S), reviewNudges: [{ studentEmail: student, at: iso(now) }, ...(s.reviewNudges ?? [])] } as DemoState };
}

/** What the student sees: who holds the oldest unsigned submitted week, and since when. */
export function waitingOn(state: DemoState, now = new Date()): { supervisorEmail: string; supervisorName: string; weekStart: string; since: string; weeks: number; canNudgeAt?: string } | undefined {
  const s = state as S;
  const today = lagosDate(now);
  const pending = new Map<string, { weekStart: string; assignmentId: string; since: string }>();
  for (const entry of state.entries) {
    if (entry.status !== "submitted" && entry.status !== "approved") continue;
    const weekStart = mondayOf(entry.date);
    const assignmentId = entry.assignmentId ?? placementForWorkDate(state, entry.date)?.id;
    if (!weekStart || weekStart > today || !assignmentId || state.weeklyReviews.some((review) => review.weekStart === weekStart && review.assignmentId === assignmentId)) continue;
    const key = `${weekStart}|${assignmentId}`;
    const since = addDays(weekStart, 5);
    if (!pending.has(key)) pending.set(key, { weekStart, assignmentId, since: since < today ? since : today });
  }
  const oldest = [...pending.values()].sort((a, b) => a.weekStart.localeCompare(b.weekStart))[0];
  if (!oldest) return undefined;
  const placement = [state.scheduledPlacement, state.placement, ...(state.centerHistory ?? [])].find((item) => item?.id === oldest.assignmentId);
  if (!placement?.supervisorEmail) return undefined;
  const last = (s.reviewNudges ?? []).filter((item) => item.studentEmail === email(state.student.email)).map((item) => new Date(item.at).getTime()).sort((a, b) => b - a)[0];
  const canNudgeAt = last && now.getTime() - last < NUDGE_COOLDOWN_HOURS * 3600 * 1000 ? iso(new Date(last + NUDGE_COOLDOWN_HOURS * 3600 * 1000)) : undefined;
  return { supervisorEmail: email(placement.supervisorEmail), supervisorName: placement.supervisorName ?? "your supervisor", weekStart: oldest.weekStart, since: oldest.since, weeks: pending.size, ...(canNudgeAt ? { canNudgeAt } : {}) };
}

async function resolve(state: DemoState, token: string, now: Date) {
  const tokenHash = await hashReviewToken(token);
  if (!tokenHash) return undefined;
  const link = (state as S).reviewLinks?.find((item) => item.tokenHash === tokenHash);
  if (!link || link.status !== "open" || now.getTime() >= new Date(link.expiresAt).getTime()) return undefined;
  return link;
}

function weekView(state: DemoState, contract: AccountContractState, link: ReviewLink, item: ReviewLinkItem): ReviewWeekView | undefined {
  const entries = weekDates(state, item.weekStart, item.assignmentId);
  const visible = entries.filter((entry) => entry.status !== "draft");
  if (!item.decision && (!visible.length || !visible.every((entry) => canSupervisorReviewDate(state, contract, link.supervisorEmail, entry.date)))) return undefined;
  const placement = [state.scheduledPlacement, state.placement, ...(state.centerHistory ?? [])].find((record) => record?.id === item.assignmentId);
  const drafts = entries.filter((entry) => entry.status === "draft").length;
  const returned = entries.filter((entry) => entry.status === "needs_changes").length;
  const ready = !drafts && !returned && visible.length > 0;
  return {
    key: `${item.weekStart}|${item.assignmentId}`, studentEmail: item.studentEmail, studentName: item.studentName,
    institution: placement?.snapshot?.institutionName ?? state.student.institution, course: placement?.snapshot?.course ?? state.student.course,
    businessName: placement?.snapshot?.businessName ?? "", assignmentId: item.assignmentId, weekStart: item.weekStart, weekEnding: addDays(item.weekStart, 5),
    days: visible.sort((a, b) => a.date.localeCompare(b.date)).map((entry) => ({ date: entry.date, summary: entry.summary, skills: entry.skills, entryStatus: entry.status, attendance: state.checkIns.find((check) => check.date === entry.date)?.status })),
    ...(item.decision ? { decision: item.decision, decidedAt: item.decidedAt } : {}), ready,
    ...(ready ? {} : { blockedReason: returned ? "Waiting for the student to correct a returned entry." : "The student still has an unsubmitted draft this week." }),
  };
}

/** Opening a link only reads. WhatsApp link previews and repeat opens never change anything. */
export async function openReviewLink(state: DemoState, contract: AccountContractState, token: string, now = new Date()): Promise<ReviewResult> {
  const link = await resolve(state, token, now);
  if (!link) return { ok: false, state, error: UNAVAILABLE };
  const contact = supervisorContact(state, link.supervisorEmail);
  const weeks = link.items.map((item) => weekView(state, contract, link, item)).filter((item): item is ReviewWeekView => !!item);
  if (!weeks.length) return { ok: false, state, error: UNAVAILABLE };
  return { ok: true, state, view: { linkId: link.id, supervisorEmail: link.supervisorEmail, supervisorName: contact?.name ?? link.supervisorEmail, expiresAt: link.expiresAt, savedSignature: contact?.savedSignature, weeks } };
}

function closeItem(state: S, link: ReviewLink, key: string, decision: ReviewLinkItem["decision"], now: Date): S {
  const items = link.items.map((item) => `${item.weekStart}|${item.assignmentId}` === key ? { ...item, decision, decidedAt: iso(now) } : item);
  const status = items.every((item) => item.decision) ? "closed" as const : link.status;
  return { ...state, reviewLinks: (state.reviewLinks ?? []).map((item) => item.id === link.id ? { ...link, items, status } : item) };
}

const SIGNATURE = /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/;

export interface ApproveInput { weekKey: string; remark: string; signature?: string; rememberSignature?: boolean; absentDates?: string[] }

/**
 * Explicit approval of one week: confirms attendance (or marks the days the supervisor unticked as
 * disputed), approves the submitted entries and records the weekly remark, signature and real date.
 */
export async function approveWeekByLink(state: DemoState, contract: AccountContractState, token: string, input: ApproveInput, now = new Date()): Promise<ReviewResult> {
  const link = await resolve(state, token, now);
  if (!link) return { ok: false, state, error: UNAVAILABLE };
  const item = link.items.find((candidate) => `${candidate.weekStart}|${candidate.assignmentId}` === input.weekKey);
  if (!item || item.decision) return { ok: false, state, error: "This week has already been reviewed." };
  const view = weekView(state, contract, link, item);
  if (!view) return { ok: false, state, error: UNAVAILABLE };
  if (!view.ready) return { ok: false, state, error: view.blockedReason };
  const remark = input.remark.trim();
  if (remark.length < 3 || remark.length > 600) return { ok: false, state, error: "Write a short remark about the student's week." };
  const contact = supervisorContact(state, link.supervisorEmail);
  const signature = input.signature ?? contact?.savedSignature;
  if (!signature || !SIGNATURE.test(signature)) return { ok: false, state, error: "Add your signature to approve this week." };
  const absent = new Set(input.absentDates ?? []);
  const today = lagosDate(now);
  let next: DemoState = state;
  for (const day of view.days) {
    if (day.attendance === "pending") next = reduceDemo(next, { type: "CONFIRM_CHECKIN", date: day.date, status: absent.has(day.date) ? "disputed" : "confirmed", note: absent.has(day.date) ? "Marked not present during weekly review" : undefined });
    if (day.entryStatus === "submitted") next = reduceDemo(next, { type: "REVIEW_ENTRY", date: day.date, status: "approved" });
  }
  const placement = [state.scheduledPlacement, state.placement, ...(state.centerHistory ?? [])].find((record) => record?.id === item.assignmentId);
  const signed = reduceDemo(next, { type: "REVIEW_WEEK", weekStart: item.weekStart, assignmentId: item.assignmentId, status: "approved", feedback: remark, supervisorName: placement?.supervisorName ?? contact?.name ?? "Supervisor", signature, date: today });
  if (signed === next || !signed.weeklyReviews.some((review) => review.weekStart === item.weekStart && review.assignmentId === item.assignmentId)) return { ok: false, state, error: "This week could not be signed. Check the training dates and try again." };
  let result = closeItem(signed as S, link, input.weekKey, "approved", now);
  if (input.signature && input.rememberSignature && contact) result = { ...result, supervisorContacts: (result.supervisorContacts ?? []).map((record) => record.email === contact.email ? { ...record, savedSignature: input.signature, signatureSavedAt: iso(now) } : record) };
  return { ok: true, state: result as DemoState };
}

/** Return the week with a reason. Submitted entries go back to the student; attendance stays pending. */
export async function returnWeekByLink(state: DemoState, contract: AccountContractState, token: string, weekKey: string, reason: string, now = new Date()): Promise<ReviewResult> {
  const link = await resolve(state, token, now);
  if (!link) return { ok: false, state, error: UNAVAILABLE };
  const item = link.items.find((candidate) => `${candidate.weekStart}|${candidate.assignmentId}` === weekKey);
  if (!item || item.decision) return { ok: false, state, error: "This week has already been reviewed." };
  const view = weekView(state, contract, link, item);
  if (!view) return { ok: false, state, error: UNAVAILABLE };
  const text = reason.trim();
  if (text.length < 5 || text.length > 600) return { ok: false, state, error: "Tell the student what to change (at least a few words)." };
  let next: DemoState = state;
  for (const day of view.days) if (day.entryStatus === "submitted") next = reduceDemo(next, { type: "REVIEW_ENTRY", date: day.date, status: "needs_changes", feedback: text });
  if (next === state) return { ok: false, state, error: "There are no submitted entries to return this week." };
  return { ok: true, state: closeItem(next as S, link, weekKey, "returned", now) as DemoState };
}
