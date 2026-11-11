"use client";

import { useEffect, useState } from "react";
import { loadDemoState, saveDemoState } from "@/lib/demo";
import { loadContractState } from "@/lib/account-contract";
import { approveWeekByLink, openReviewLink, returnWeekByLink, type ReviewLinkView, type ReviewWeekView } from "@/lib/review-links";
import SignaturePad from "../../signature-pad";
import "./review.css";

const QUICK_REMARKS = ["Good progress this week.", "Satisfactory work.", "Hardworking and punctual.", "Needs more practice but improving."];

function pretty(date: string) {
  const value = new Date(`${date}T12:00:00Z`);
  return Number.isNaN(value.getTime()) ? date : value.toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
}

export default function ReviewByLink({ token }: { token: string }) {
  const [view, setView] = useState<ReviewLinkView | null>(null);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);

  async function refresh() {
    const result = await openReviewLink(loadDemoState(), loadContractState(), token);
    setView(result.view ?? null);
    setError(result.ok ? "" : result.error ?? "This link is not available.");
    setLoaded(true);
  }
  useEffect(() => { void refresh(); }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!loaded) return <main className="rv-shell"><p className="rv-muted">Opening review…</p></main>;
  if (!view) return <main className="rv-shell"><header className="rv-head"><span className="rv-brand">SIWIT</span><h1>Weekly review</h1></header><section className="rv-card"><h2>Link unavailable</h2><p>{error}</p><p className="rv-muted">If a student is waiting for you, they can send a fresh reminder, or the SIWIT desk will contact you.</p></section></main>;

  const open = view.weeks.filter((week) => !week.decision);
  return <main className="rv-shell">
    <header className="rv-head">
      <span className="rv-brand">SIWIT</span>
      <h1>Hello {view.supervisorName.split(" ")[0]}</h1>
      <p>{open.length ? `${open.length} week${open.length === 1 ? "" : "s"} waiting for your review.` : "All done. Thank you — the students have been notified."}</p>
      <small>Link expires {new Date(view.expiresAt).toLocaleDateString("en-NG", { day: "numeric", month: "short", timeZone: "Africa/Lagos" })} · Demo: fictional data</small>
    </header>
    {view.weeks.map((week) => <WeekCard key={week.key} week={week} token={token} savedSignature={view.savedSignature} onDone={(decision, signature) => setView((current) => current && {
      ...current,
      savedSignature: signature ?? current.savedSignature,
      // Update locally: once the last week is decided the link closes, and re-opening it would show "unavailable".
      weeks: current.weeks.map((item) => item.key === week.key ? { ...item, decision, decidedAt: new Date().toISOString() } : item),
    })} />)}
  </main>;
}

function WeekCard({ week, token, savedSignature, onDone }: { week: ReviewWeekView; token: string; savedSignature?: string; onDone: (decision: "approved" | "returned", rememberedSignature?: string) => void }) {
  const [remark, setRemark] = useState("");
  const [absent, setAbsent] = useState<string[]>([]);
  const [signature, setSignature] = useState("");
  const [remember, setRemember] = useState(true);
  const [signing, setSigning] = useState(false);
  const [mode, setMode] = useState<"approve" | "return">("approve");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const usedSignature = signature || savedSignature;

  async function submit() {
    setBusy(true); setError("");
    const state = loadDemoState(); const contract = loadContractState();
    const result = mode === "approve"
      ? await approveWeekByLink(state, contract, token, { weekKey: week.key, remark, signature: signature || undefined, rememberSignature: !!signature && remember, absentDates: absent })
      : await returnWeekByLink(state, contract, token, week.key, reason);
    if (result.ok) { saveDemoState(result.state); onDone(mode === "approve" ? "approved" : "returned", mode === "approve" && signature && remember ? signature : undefined); } else setError(result.error ?? "Something went wrong.");
    setBusy(false);
  }

  if (week.decision) return <section className="rv-card rv-done"><div className="rv-row"><div><strong>{week.studentName}</strong><small>Week ending {pretty(week.weekEnding)}</small></div><span className={`rv-pill ${week.decision}`}>{week.decision === "approved" ? "Approved & signed" : "Returned to student"}</span></div></section>;

  return <section className="rv-card">
    <div className="rv-row"><div><strong>{week.studentName}</strong><small>{week.course} · {week.institution}</small></div><span className="rv-pill">Week ending {pretty(week.weekEnding)}</span></div>
    <ul className="rv-days">{week.days.map((day) => <li key={day.date}>
      <div className="rv-day-head"><b>{pretty(day.date)}</b>
        {mode === "approve" && day.attendance === "pending" && <label className="rv-present"><input type="checkbox" checked={!absent.includes(day.date)} onChange={(event) => setAbsent((list) => event.target.checked ? list.filter((item) => item !== day.date) : [...list, day.date])} />Present</label>}
        {day.attendance && day.attendance !== "pending" && <span className="rv-muted">{day.attendance}</span>}
      </div>
      <blockquote>{day.summary}</blockquote>{day.skills && <small>Tools: {day.skills}</small>}
    </li>)}</ul>
    {!week.ready ? <p className="rv-warn">{week.blockedReason}</p> : <>
      <div className="rv-tabs" role="tablist"><button role="tab" aria-selected={mode === "approve"} onClick={() => setMode("approve")}>Approve week</button><button role="tab" aria-selected={mode === "return"} onClick={() => setMode("return")}>Return with reason</button></div>
      {mode === "approve" ? <>
        <label className="rv-label">Your remark<textarea value={remark} onChange={(event) => setRemark(event.target.value)} maxLength={600} placeholder="How did the student do this week?" /></label>
        <div className="rv-chips">{QUICK_REMARKS.map((text) => <button key={text} type="button" onClick={() => setRemark(text)}>{text}</button>)}</div>
        <div className="rv-sign">{usedSignature ? <img src={usedSignature} alt="Your signature" /> : <span className="rv-muted">No signature yet</span>}<button type="button" className="rv-link" onClick={() => setSigning(true)}>{usedSignature ? "Sign again" : "Add signature"}</button></div>
        {signature && <label className="rv-remember"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />Keep this signature for future weeks (you still tap Approve each time)</label>}
        {absent.length > 0 && <p className="rv-muted">{absent.length} day{absent.length === 1 ? "" : "s"} will be marked not present.</p>}
        <button className="rv-primary" disabled={busy || remark.trim().length < 3 || !usedSignature} onClick={submit}>{busy ? "Signing…" : "Approve & sign week"}</button>
      </> : <>
        <label className="rv-label">What should the student change?<textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={600} placeholder="e.g. Describe the tools you used on Tuesday." /></label>
        <button className="rv-primary rv-return" disabled={busy || reason.trim().length < 5} onClick={submit}>{busy ? "Sending…" : "Return to student"}</button>
      </>}
      {error && <p className="rv-warn" role="alert">{error}</p>}
    </>}
    {signing && <SignaturePad label="Your signature" onSave={(image) => { setSignature(image); setSigning(false); }} onClose={() => setSigning(false)} />}
  </section>;
}
