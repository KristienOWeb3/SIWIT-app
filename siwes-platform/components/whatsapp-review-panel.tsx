"use client";

import Link from "next/link";
import { useState } from "react";
import type { DemoState } from "@/lib/demo";
import type { AccountContractState } from "@/lib/account-contract";
import { issueWeeklyDigest, nudgeSupervisor, pendingReviewWeeks, runReviewSchedule, saveSupervisorContact, supervisorContact, waitingOn, type ReviewLinkState } from "@/lib/review-links";

function lagosToday() {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
const when = (value: string) => new Date(value).toLocaleString("en-NG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });
const kindLabel = { weekly_digest: "Weekly review", reminder: "Reminder", student_nudge: "Student reminder", desk_escalation: "Escalated to SIWIT desk" } as const;

/** Supervisor side: WhatsApp number, the (simulated) Saturday message and its outbox. */
export function SupervisorWhatsAppPanel({ state, contract, actorEmail, supervisorName, onState }: { state: DemoState; contract: AccountContractState; actorEmail: string; supervisorName: string; onState: (next: DemoState, notice: string) => void }) {
  const contact = supervisorContact(state, actorEmail);
  const [phone, setPhone] = useState(contact?.phone ?? "");
  const [error, setError] = useState("");
  const pending = pendingReviewWeeks(state, contract, actorEmail, lagosToday());
  const outbox = ((state as DemoState & ReviewLinkState).reviewOutbox ?? []).filter((message) => message.to === contact?.phone || message.channel === "desk").slice(0, 6);

  function save() {
    const result = saveSupervisorContact(state, { email: actorEmail, name: supervisorName, phone });
    if (!result.ok) { setError(result.error ?? ""); return; }
    setError(""); setPhone(supervisorContact(result.state, actorEmail)?.phone ?? phone);
    onState(result.state, "WhatsApp number saved. Weekly review links will go to this number.");
  }
  async function send() {
    const result = await issueWeeklyDigest(state, contract, actorEmail);
    if (!result.ok) { setError(result.error ?? ""); return; }
    setError(""); onState(result.state, "Weekly review link sent (simulated WhatsApp). Open it from the outbox below.");
  }
  async function schedule() {
    const result = await runReviewSchedule(state);
    onState(result.state, result.message ? `${kindLabel[result.message.kind]} sent.` : "No reminders are due yet. Reminders go out on day 3 and day 5; the desk is alerted on day 7.");
  }

  return <section className="panel" aria-labelledby="wa-review-title">
    <div className="panel-top"><div><span className="eyebrow">REVIEW FROM YOUR PHONE</span><h2 id="wa-review-title">WhatsApp weekly review</h2></div><span className={`badge ${pending.length ? "waiting" : "success"}`}>{pending.length} week{pending.length === 1 ? "" : "s"} waiting</span></div>
    <p className="lead">Every Saturday you get one message with a link. Open it, read the week, tap approve or return. No password needed.</p>
    <div className="form-block">
      <label>Your WhatsApp number<input inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="0803 123 4567" /></label>
      <div className="button-row"><button className="button outline" onClick={save}>{contact ? "Update number" : "Save number"}</button><button className="button dark" disabled={!contact || !pending.length} onClick={send}>Send this week&apos;s link now</button><button className="button outline" disabled={!contact} onClick={schedule}>Run reminder check</button></div>
      {error && <p className="hint" role="alert">{error}</p>}
      <p>Demo: messages are simulated and shown below instead of being sent.</p>
    </div>
    {outbox.length > 0 && <div className="record-list">{outbox.map((message) => <div className="record" key={message.id}><div><strong>{kindLabel[message.kind]} · {when(message.createdAt)}</strong><p>{message.body.replace(/https:\/\/app\.siwit\.com\.ng\/review\/[A-Za-z0-9_-]+/, "[review link]")}</p></div>{message.reviewPath && <Link className="button dark" href={message.reviewPath} target="_blank">Open link</Link>}</div>)}</div>}
  </section>;
}

/** Student side: who is holding the review up, and a rate-limited nudge. */
export function StudentReviewWaiting({ state, contract, onState }: { state: DemoState; contract: AccountContractState; onState: (next: DemoState, notice: string) => void }) {
  const waiting = waitingOn(state);
  const [busy, setBusy] = useState(false);
  if (!waiting) return null;
  const since = new Date(`${waiting.since}T12:00:00Z`).toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
  async function nudge() {
    setBusy(true);
    const result = await nudgeSupervisor(state, contract, state.student.email);
    onState(result.state, result.ok ? `Reminder sent to ${waiting!.supervisorName} on WhatsApp.` : result.error ?? "Reminder unavailable.");
    setBusy(false);
  }
  return <section className="panel" aria-label="Supervisor review status">
    <div className="panel-top"><div><span className="eyebrow">WEEKLY SIGN-OFF</span><h2>Waiting for {waiting.supervisorName}</h2></div><span className="badge waiting">{waiting.weeks} week{waiting.weeks === 1 ? "" : "s"}</span></div>
    <p className="lead">Since {since}. Your supervisor gets automatic reminders, and the SIWIT desk calls them if a week waits 7 days.</p>
    <button className="button outline" disabled={busy || !!waiting.canNudgeAt} onClick={nudge}>{waiting.canNudgeAt ? `You can remind again ${when(waiting.canNudgeAt)}` : "Remind my supervisor"}</button>
  </section>;
}
