"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { WEEK_STATE_LABEL, type PilotWeek } from "../../../lib/pilot";
import SignaturePad from "../../signature-pad";
import { signInHere } from "../../../lib/sign-in-path";

type Placement = {
  id: string;
  start_date: string;
  end_date: string;
  supervisor_name: string | null;
  supervisor_email: string | null;
  workplace_name: string;
  workplace_address: string;
  student_name?: string | null;
  department?: string | null;
  institution_name?: string;
  weeks: PilotWeek[];
};

type StudentData = {
  today: string;
  student: { full_name: string | null };
  pendingCode: { supervisor_email: string; supervisor_name: string; workplace_name: string; expires_at: string } | null;
  placements: Placement[];
};

type SupervisorData = { today: string; placements: Placement[]; savedSignature?: boolean };

type Mode =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "student"; data: StudentData }
  | { kind: "supervisor"; data: SupervisorData };

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined
    ? { cache: "no-store" }
    : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error ?? "Something went wrong. Please try again."), { status: res.status });
  return json as T;
}

export function formatDate(date: string) {
  return new Date(`${date.slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}

/** The live pilot logbook: a student's weeks, or the placements a supervisor signs. */
export default function LogbookWorkspace() {
  const { isLoaded, isSignedIn } = useUser();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>({ kind: "loading" });

  const load = useCallback(async () => {
    try {
      const session = await api<{ membership: { role: string } | null }>("/api/session");
      if (session.membership?.role === "student") {
        setMode({ kind: "student", data: await api<StudentData>("/api/pilot?view=student") });
      } else {
        setMode({ kind: "supervisor", data: await api<SupervisorData>("/api/pilot?view=supervisor") });
      }
    } catch (error) {
      setMode({ kind: "error", message: (error as Error).message });
    }
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      router.replace(signInHere());
      return;
    }
    // Loading is async, so the state update lands after this effect.
    void load();
  }, [isLoaded, isSignedIn, router, load]);

  if (mode.kind === "loading") {
    return <div className="account-card logbook-card"><h1>Logbook</h1><p aria-live="polite">Loading your logbook…</p></div>;
  }
  if (mode.kind === "error") {
    return <div className="account-card logbook-card">
      <h1>Logbook</h1>
      <div className="account-panel" role="alert">
        <strong>We couldn&apos;t load your logbook.</strong>
        <p>{mode.message}</p>
        <div className="account-actions">
          <button className="account-button" type="button" onClick={() => { setMode({ kind: "loading" }); void load(); }}>Try again</button>
          <Link className="account-button secondary" href="/account">Back to your account</Link>
        </div>
      </div>
    </div>;
  }
  return mode.kind === "student"
    ? <StudentLogbook data={mode.data} reload={load} />
    : <SupervisorDesk data={mode.data} reload={load} />;
}

function StudentLogbook({ data, reload }: { data: StudentData; reload: () => Promise<void> }) {
  const current = data.placements.find((p) => p.start_date <= data.today && p.end_date >= data.today) ?? data.placements[0];
  return <div className="account-card logbook-card">
    <span className="site-overline">Student logbook</span>
    <h1>{data.student.full_name ? `${data.student.full_name.split(" ")[0]}'s logbook` : "Your logbook"}</h1>
    {current
      ? <>
        <PlacementSummary placement={current} />
        <EntryForm placement={current} today={data.today} reload={reload} />
        <WeekList weeks={current.weeks} />
      </>
      : <ConnectSupervisor pending={data.pendingCode} reload={reload} />}
    <p className="account-note"><Link href="/account">Back to your account</Link></p>
  </div>;
}

function PlacementSummary({ placement }: { placement: Placement }) {
  return <div className="account-panel">
    <strong>{placement.workplace_name}</strong>
    <p>{placement.workplace_address}</p>
    <p>
      {formatDate(placement.start_date)} to {formatDate(placement.end_date)}.
      {placement.student_name
        ? ` Student: ${placement.student_name}${placement.department ? `, ${placement.department}` : ""}.`
        : ` Supervisor: ${placement.supervisor_name ?? placement.supervisor_email}.`}
    </p>
    <p><Link href={`/account/logbook/print?placement=${placement.id}`}>Print or save this logbook as a PDF</Link></p>
  </div>;
}

function ConnectSupervisor({ pending, reload }: { pending: StudentData["pendingCode"]; reload: () => Promise<void> }) {
  const [form, setForm] = useState({ supervisorName: "", supervisorEmail: "", workplaceName: "", workplaceAddress: "", periodStart: "", periodEnd: "" });
  const [issued, setIssued] = useState<{ code: string; supervisor_email: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: event.target.value });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      setIssued(await api("/api/pilot", { action: "issueCode", ...form }));
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (issued) {
    return <div className="account-panel">
      <strong>Give this code to your supervisor</strong>
      <p className="logbook-code" aria-label="Supervision code">{issued.code}</p>
      <p>
        It works once, for 24 hours, and only when they sign in to SIWIT as <b>{issued.supervisor_email}</b>.
        They sign in to SIWIT with that email, open <b>Logbook</b> from their account, enter the code and confirm they supervise you.
        This is the only time the code is shown, so write it down or send it to them now.
      </p>
      <div className="account-actions">
        <button className="account-button" type="button" onClick={() => void reload()}>My supervisor has accepted</button>
      </div>
    </div>;
  }

  return <form className="account-panel logbook-form" onSubmit={submit}>
    <strong>Connect your workplace supervisor</strong>
    <p>Your supervisor signs your logbook each week. Enter their details, and SIWIT gives you a one-time code to pass on.</p>
    {pending && <p className="account-note">
      A code for {pending.supervisor_name} ({pending.supervisor_email}) is still waiting. Making a new one cancels it.
    </p>}
    <label>Supervisor&apos;s full name<input required value={form.supervisorName} onChange={set("supervisorName")} autoComplete="off" /></label>
    <label>Supervisor&apos;s work email<input required type="email" value={form.supervisorEmail} onChange={set("supervisorEmail")} autoComplete="off" /></label>
    <label>Workplace name<input required value={form.workplaceName} onChange={set("workplaceName")} /></label>
    <label>Workplace address<input required value={form.workplaceAddress} onChange={set("workplaceAddress")} /></label>
    <div className="logbook-row">
      <label>Start date<input required type="date" value={form.periodStart} onChange={set("periodStart")} /></label>
      <label>End date<input required type="date" value={form.periodEnd} onChange={set("periodEnd")} /></label>
    </div>
    {error && <p role="alert" className="logbook-error">{error}</p>}
    <div className="account-actions"><button className="account-button" disabled={busy}>{busy ? "Making code…" : "Get a supervision code"}</button></div>
  </form>;
}

function EntryForm({ placement, today, reload }: { placement: Placement; today: string; reload: () => Promise<void> }) {
  const latest = today > placement.end_date ? placement.end_date : today;
  const [date, setDate] = useState(latest);
  const [description, setDescription] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  if (today < placement.start_date) {
    return <div className="account-panel"><strong>Your placement starts on {formatDate(placement.start_date)}</strong><p>You can write entries from that day.</p></div>;
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api("/api/pilot", { action: "addEntry", placementId: placement.id, entryDate: date, description });
      setDescription("");
      setMessage({ ok: true, text: `Saved your entry for ${formatDate(date)}.` });
      await reload();
    } catch (failure) {
      setMessage({ ok: false, text: (failure as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return <form className="account-panel logbook-form" onSubmit={submit}>
    <strong>Today&apos;s entry</strong>
    <label>Date<input type="date" required min={placement.start_date} max={latest} value={date} onChange={(e) => setDate(e.target.value)} /></label>
    <label>What did you do and learn?
      <textarea required minLength={10} maxLength={5000} rows={5} value={description} onChange={(e) => setDescription(e.target.value)} />
    </label>
    <p className="account-note">Writing the same date again replaces that day&apos;s entry until your supervisor signs the week.</p>
    {message && <p role={message.ok ? "status" : "alert"} className={message.ok ? "logbook-ok" : "logbook-error"}>{message.text}</p>}
    <div className="account-actions"><button className="account-button" disabled={busy}>{busy ? "Saving…" : "Save entry"}</button></div>
  </form>;
}

export function WeekList({ weeks, sign }: { weeks: PilotWeek[]; sign?: (week: PilotWeek) => React.ReactNode }) {
  const shown = [...weeks].reverse().filter((week) => week.state !== "not_started" || week.entries.length > 0);
  if (shown.length === 0) return null;
  return <div className="logbook-weeks">
    {shown.map((week) => <details key={week.start} className="account-panel logbook-week" open={week.state === "returned" || week.state === "waiting"}>
      <summary>
        <span>Week {week.number} · {formatDate(week.start)}</span>
        <span className={`logbook-state ${week.state}`}>{WEEK_STATE_LABEL[week.state]}</span>
      </summary>
      {week.entries.length === 0 && <p>No entries yet.</p>}
      {week.entries.map((entry) => <div key={entry.id} className="logbook-entry">
        <b>{formatDate(entry.entry_date)}</b>
        <p>{entry.description}</p>
      </div>)}
      {week.signoff && <p className="account-note">
        {week.signoff.decision === "approved" ? "Signed" : "Returned"} by {week.signoff.signer_name} on {formatDate(week.signoff.signed_at)}
        {week.signoff.remark ? `: “${week.signoff.remark}”` : "."}
        {week.signoff.decision === "approved" && week.signoff.signature_id ? " Signature drawn on screen." : ""}
      </p>}
      {sign?.(week)}
    </details>)}
  </div>;
}

function SupervisorDesk({ data, reload }: { data: SupervisorData; reload: () => Promise<void> }) {
  return <div className="account-card logbook-card">
    <span className="site-overline">Workplace supervisor</span>
    <h1>Students you supervise</h1>
    <RedeemCode reload={reload} hasStudents={data.placements.length > 0} />
    {data.placements.map((placement) => <section key={placement.id} className="logbook-supervisee">
      <PlacementSummary placement={placement} />
      <WeekList weeks={placement.weeks} sign={(week) => <SignWeek placementId={placement.id} week={week} today={data.today} savedSignature={!!data.savedSignature} reload={reload} />} />
    </section>)}
    <p className="account-note"><Link href="/account">Back to your account</Link></p>
  </div>;
}

function RedeemCode({ reload, hasStudents }: { reload: () => Promise<void>; hasStudents: boolean }) {
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState<Record<string, string | null> | null>(null);
  const [fullName, setFullName] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await action(); } catch (failure) { setError((failure as Error).message); } finally { setBusy(false); }
  }

  if (preview) {
    return <form className="account-panel logbook-form" onSubmit={(event) => {
      event.preventDefault();
      void run(async () => {
        await api("/api/pilot", { action: "acceptCode", code, fullName, confirm });
        setPreview(null);
        setCode("");
        await reload();
      });
    }}>
      <strong>Confirm this student</strong>
      <p>
        {preview.student_name ?? "A student"}{preview.department ? `, ${preview.department}` : ""}, {preview.institution_name}.
        {" "}Placement at {preview.workplace_name}, {preview.workplace_address}, from {formatDate(preview.period_start ?? "")} to {formatDate(preview.period_end ?? "")}.
      </p>
      <label>Your full name, as it should appear on sign-offs
        <input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder={preview.supervisor_name ?? ""} />
      </label>
      <label className="logbook-check">
        <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} required />
        I supervise this student at this workplace.
      </label>
      {error && <p role="alert" className="logbook-error">{error}</p>}
      <div className="account-actions">
        <button className="account-button" disabled={busy}>{busy ? "Connecting…" : "Accept and connect"}</button>
        <button className="account-button secondary" type="button" onClick={() => setPreview(null)}>Cancel</button>
      </div>
    </form>;
  }

  return <form className="account-panel logbook-form" onSubmit={(event) => {
    event.preventDefault();
    void run(async () => {
      const result = await api<{ preview: Record<string, string | null> }>("/api/pilot", { action: "previewCode", code });
      setPreview(result.preview);
      setFullName(result.preview.supervisor_name ?? "");
    });
  }}>
    <strong>{hasStudents ? "Add another student" : "Enter a student's supervision code"}</strong>
    {!hasStudents && <p>Your student gets a code from SIWIT and gives it to you. It works only for the email you signed in with.</p>}
    <label>Supervision code<input required value={code} onChange={(e) => setCode(e.target.value)} placeholder="K7QM-3XRP" autoCapitalize="characters" autoComplete="off" /></label>
    {error && <p role="alert" className="logbook-error">{error}</p>}
    <div className="account-actions"><button className="account-button" disabled={busy}>{busy ? "Checking…" : "Check code"}</button></div>
  </form>;
}

function SignWeek({ placementId, week, today, savedSignature, reload }: {
  placementId: string; week: PilotWeek; today: string; savedSignature: boolean; reload: () => Promise<void>;
}) {
  const [remark, setRemark] = useState("");
  const [signature, setSignature] = useState("");
  const [useSaved, setUseSaved] = useState(savedSignature);
  const [drawing, setDrawing] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const closePad = useCallback(() => setDrawing(false), []);
  if (week.state === "signed" || week.start > today || week.entries.length === 0) return null;

  async function decide(decision: "approved" | "returned") {
    setBusy(true);
    setError("");
    try {
      const signing = decision === "approved"
        ? (useSaved && !signature ? { useSavedSignature: true } : { signature })
        : {};
      await api("/api/pilot", { action: "signWeek", placementId, weekStart: week.start, decision, remark, ...signing });
      await reload();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const ready = !!signature || useSaved;
  return <div className="logbook-form">
    <label>Remark (needed if you return the week)
      <textarea rows={2} maxLength={1000} value={remark} onChange={(e) => setRemark(e.target.value)} />
    </label>
    <div className="logbook-signature">
      {signature
        ? <img src={signature} alt="Your signature" />
        : <span>{useSaved ? "Your saved signature will be used." : "No signature yet."}</span>}
      <div className="account-actions">
        <button className="account-button secondary" type="button" onClick={() => setDrawing(true)}>{signature ? "Sign again" : "Draw signature"}</button>
        {savedSignature && signature && <button className="account-button secondary" type="button" onClick={() => { setSignature(""); setUseSaved(true); }}>Use saved signature</button>}
      </div>
    </div>
    {drawing && <SignaturePad label={`Sign week ${week.number}`} onClose={closePad} onSave={(image) => { setSignature(image); setUseSaved(false); setDrawing(false); }} />}
    {error && <p role="alert" className="logbook-error">{error}</p>}
    <div className="account-actions">
      <button className="account-button" type="button" disabled={busy || !ready} onClick={() => void decide("approved")}>Sign week {week.number}</button>
      <button className="account-button secondary" type="button" disabled={busy} onClick={() => void decide("returned")}>Return for changes</button>
    </div>
  </div>;
}
