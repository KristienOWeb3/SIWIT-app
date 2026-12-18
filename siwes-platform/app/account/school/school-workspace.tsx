"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import type { PilotWeek } from "../../../lib/pilot";
import { ROSTER_TEMPLATE_CSV, STUDENT_STATUS_LABEL, type RosterRowError, type WeekSummary } from "../../../lib/roster";
import { formatDate, WeekList } from "../logbook/logbook-workspace";
import { SIGN_GRACE_DAYS, atRisk, cohorts } from "../../../lib/reports";
import { formatCac } from "../../../lib/business";
import { signInHere } from "../../../lib/sign-in-path";

type Placement = {
  id: string;
  start_date: string;
  end_date: string;
  supervisor_name: string | null;
  supervisor_email: string | null;
  workplace_name: string;
  workplace_address: string;
  employer_name?: string | null;
  employer_cac?: string | null;
  weeks: PilotWeek[];
  summary: WeekSummary;
};

type Student = {
  id: string;
  email: string;
  full_name: string | null;
  student_number: string | null;
  department: string | null;
  session: string | null;
  claim_status: string;
  active: boolean;
  status: keyof typeof STUDENT_STATUS_LABEL;
  placements: Placement[];
};

type Overview = {
  today: string;
  institution: { id: string; name: string; domain: string; status: string };
  counts: { students: number; signedIn: number; withSupervisor: number; needsAttention: number } | null;
  students: Student[];
};

type Session = {
  email: string;
  platformAdmin: boolean;
  membership: { role: string } | null;
};

type Mode =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "admin" }
  | { kind: "register"; email: string }
  | { kind: "not_staff" }
  | { kind: "school"; data: Overview };

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined
    ? { cache: "no-store" }
    : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error ?? "Something went wrong. Please try again."), { status: res.status });
  return json as T;
}

/** The SIWES coordinator's workspace: register the school, add students, follow every student's weeks. */
export default function SchoolWorkspace() {
  const { isLoaded, isSignedIn } = useUser();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>({ kind: "loading" });

  const load = useCallback(async () => {
    try {
      const session = await api<Session>("/api/session");
      if (session.platformAdmin) return setMode({ kind: "admin" });
      if (!session.membership) return setMode({ kind: "register", email: session.email });
      if (!["institution_admin", "reviewer"].includes(session.membership.role)) return setMode({ kind: "not_staff" });
      setMode({ kind: "school", data: await api<Overview>("/api/school?view=overview") });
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
    void load();
  }, [isLoaded, isSignedIn, router, load]);

  const back = <p className="account-note"><Link href="/account">Back to your account</Link></p>;

  if (mode.kind === "loading") {
    return <div className="account-card logbook-card"><h1>Your school</h1><p aria-live="polite">Loading…</p></div>;
  }
  if (mode.kind === "error") {
    return <div className="account-card logbook-card">
      <h1>Your school</h1>
      <div className="account-panel" role="alert">
        <strong>We couldn&apos;t load your school.</strong>
        <p>{mode.message}</p>
        <div className="account-actions">
          <button className="account-button" type="button" onClick={() => { setMode({ kind: "loading" }); void load(); }}>Try again</button>
        </div>
      </div>
      {back}
    </div>;
  }
  if (mode.kind === "admin") {
    return <div className="account-card logbook-card">
      <h1>Your school</h1>
      <div className="account-panel">
        <strong>You&apos;re signed in as the SIWIT placement desk</strong>
        <p>Schools register themselves. You approve or reject each one.</p>
        <div className="account-actions"><Link className="account-button" href="/account/schools">Review schools</Link></div>
      </div>
      {back}
    </div>;
  }
  if (mode.kind === "not_staff") {
    return <div className="account-card logbook-card">
      <h1>Your school</h1>
      <div className="account-panel">
        <strong>This page is for school SIWES staff</strong>
        <p>Your account is set up for a different role. Students and supervisors use the logbook.</p>
        <div className="account-actions"><Link className="account-button" href="/account/logbook">Open the logbook</Link></div>
      </div>
      {back}
    </div>;
  }
  if (mode.kind === "register") return <div className="account-card logbook-card"><RegisterSchool email={mode.email} reload={load} />{back}</div>;

  const { data } = mode;
  if (data.institution.status !== "approved") {
    return <div className="account-card logbook-card">
      <span className="site-overline">SIWES office</span>
      <h1>{data.institution.name}</h1>
      <div className="account-panel" role="status">
        {data.institution.status === "rejected"
          ? <><strong>SIWIT couldn&apos;t approve this school</strong><p>Reply to the SIWIT team&apos;s email, or contact SIWIT, to find out why and what to send.</p></>
          : <><strong>Waiting for SIWIT to approve your school</strong><p>SIWIT checks that {data.institution.domain} belongs to {data.institution.name} before your roster opens. You can close this page; your request is saved.</p></>}
      </div>
      {back}
    </div>;
  }

  return <div className="account-card school-card">
    <span className="site-overline">SIWES office</span>
    <h1>{data.institution.name}</h1>
    {data.counts && <div className="school-counts">
      <div><b>{data.counts.students}</b><span>students</span></div>
      <div><b>{data.counts.signedIn}</b><span>signed in</span></div>
      <div><b>{data.counts.withSupervisor}</b><span>with a supervisor</span></div>
      <div><b>{data.counts.needsAttention}</b><span>need attention</span></div>
    </div>}
    <Reports students={data.students} today={data.today} />
    <AddStudent reload={load} />
    <ImportRoster reload={load} />
    <Roster students={data.students} reload={load} />
    {back}
  </div>;
}

/** Completion by cohort, the students to chase first, and the CSV for the SIWES office's own records. */
function Reports({ students, today }: { students: Student[]; today: string }) {
  const rows = cohorts(students, today);
  const concerns = atRisk(students, today);
  const [showAll, setShowAll] = useState(false);
  if (rows.length === 0) return null;
  const shown = showAll ? concerns : concerns.slice(0, 8);
  return <section className="account-panel school-report" aria-label="Reports">
    <div className="school-row-head"><strong>How your students are doing</strong><a href="/api/school?view=report&format=csv" download>Download CSV</a></div>
    <div className="school-report-wrap">
      <table className="school-report-table">
        <thead><tr><th>Session</th><th>Department</th><th>Students</th><th>Signed in</th><th>With supervisor</th><th>Weeks signed</th><th>Need attention</th></tr></thead>
        <tbody>{rows.map((row) => <tr key={`${row.session}|${row.department}`}>
          <td>{row.session}</td><td>{row.department}</td><td>{row.students}</td><td>{row.signedIn}</td><td>{row.withSupervisor}</td>
          <td>{row.completion === null ? "No weeks ended yet" : `${row.weeksSigned} of ${row.weeksDue} (${row.completion}%)`}</td>
          <td>{row.atRisk}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <p className="account-note">Weeks signed counts weeks that have ended. A supervisor has {SIGN_GRACE_DAYS} days after a week ends before it shows as late.</p>
    {concerns.length > 0 && <div className="school-problems">
      <strong>Chase these students first</strong>
      <ul>{shown.map(({ student, reasons }) => <li key={student.id}>
        <b>{student.full_name ?? student.email}</b>{student.department ? ` (${student.department})` : ""}: {reasons.join("; ")}.
      </li>)}</ul>
      {concerns.length > shown.length && <button className="account-button secondary" type="button" onClick={() => setShowAll(true)}>Show all {concerns.length}</button>}
    </div>}
  </section>;
}

function RegisterSchool({ email, reload }: { email: string; reload: () => Promise<void> }) {
  const [name, setName] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const domain = email.split("@")[1] ?? "";

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/institutions", { name });
      await reload();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <span className="site-overline">For SIWES coordinators</span>
    <h1>Register your school</h1>
    <form className="account-panel logbook-form" onSubmit={submit}>
      <strong>Your school on SIWIT</strong>
      <p>
        You&apos;re signed in as <b>{email}</b>. SIWIT links your school to <b>{domain}</b>, so use your official school email,
        not a personal one. SIWIT checks each school before its roster opens.
      </p>
      <label>School&apos;s full name<input required minLength={3} maxLength={160} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your university’s full name" /></label>
      <label className="logbook-check">
        <input type="checkbox" checked={confirm} onChange={(e) => setConfirm(e.target.checked)} required />
        I work in this school&apos;s SIWES office, or I have its permission to set it up.
      </label>
      {error && <p role="alert" className="logbook-error">{error}</p>}
      <div className="account-actions"><button className="account-button" disabled={busy || !confirm}>{busy ? "Sending…" : "Ask SIWIT to approve my school"}</button></div>
    </form>
  </>;
}

const EMPTY_STUDENT = { fullName: "", email: "", matricNumber: "", department: "", session: "", course: "" };

function AddStudent({ reload }: { reload: () => Promise<void> }) {
  const [form, setForm] = useState(EMPTY_STUDENT);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: event.target.value });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      await api("/api/school", { action: "addStudent", ...form });
      setMessage({ ok: true, text: `Added ${form.fullName}. They can sign in with ${form.email.trim().toLowerCase()} to open their logbook.` });
      setForm({ ...EMPTY_STUDENT, department: form.department, session: form.session });
      await reload();
    } catch (failure) {
      setMessage({ ok: false, text: (failure as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return <details className="account-panel">
    <summary><strong>Add one student</strong></summary>
    <form className="logbook-form" onSubmit={submit}>
      <label>Full name<input required value={form.fullName} onChange={set("fullName")} autoComplete="off" /></label>
      <label>Student&apos;s email<input required type="email" value={form.email} onChange={set("email")} autoComplete="off" /></label>
      <div className="logbook-row">
        <label>Matric number<input required value={form.matricNumber} onChange={set("matricNumber")} autoComplete="off" /></label>
        <label>Session<input required value={form.session} onChange={set("session")} placeholder="2026/2027" pattern="\d{4}/\d{4}" /></label>
      </div>
      <label>Department<input required value={form.department} onChange={set("department")} /></label>
      <label>Course (optional)<input value={form.course} onChange={set("course")} /></label>
      {message && <p role={message.ok ? "status" : "alert"} className={message.ok ? "logbook-ok" : "logbook-error"}>{message.text}</p>}
      <div className="account-actions"><button className="account-button" disabled={busy}>{busy ? "Adding…" : "Add student"}</button></div>
    </form>
  </details>;
}

type ImportResult = { ready: number; added: number; errors: RosterRowError[]; skipped: { email: string; reason: string }[] };

function ImportRoster({ reload }: { reload: () => Promise<void> }) {
  const [csv, setCsv] = useState("");
  const [fileName, setFileName] = useState("");
  const [defaultSession, setDefaultSession] = useState("");
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [done, setDone] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function readFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setPreview(null);
    setDone(null);
    setError("");
    if (!file) return;
    if (file.size > 1_000_000) { setError("That file is too large. Split it into files under 1 MB."); return; }
    setFileName(file.name);
    setCsv(await file.text());
  }

  async function run(dryRun: boolean) {
    setBusy(true);
    setError("");
    try {
      const result = await api<ImportResult>("/api/school", { action: "importRoster", csv, defaultSession, dryRun });
      if (dryRun) setPreview(result);
      else { setDone(result); setPreview(null); setCsv(""); setFileName(""); await reload(); }
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const template = `data:text/csv;charset=utf-8,${encodeURIComponent(ROSTER_TEMPLATE_CSV)}`;
  const problems = (result: ImportResult) => <>
    {result.errors.length > 0 && <div className="school-problems">
      <b>{result.errors.length} row{result.errors.length === 1 ? "" : "s"} to fix in your file</b>
      <ul>{result.errors.slice(0, 20).map((e) => <li key={e.row}>Row {e.row}: {e.message}</li>)}</ul>
      {result.errors.length > 20 && <p>And {result.errors.length - 20} more.</p>}
    </div>}
    {result.skipped.length > 0 && <div className="school-problems">
      <b>{result.skipped.length} skipped</b>
      <ul>{result.skipped.slice(0, 20).map((s) => <li key={s.email}>{s.email}: {s.reason}</li>)}</ul>
      {result.skipped.length > 20 && <p>And {result.skipped.length - 20} more.</p>}
    </div>}
  </>;

  return <details className="account-panel" open={Boolean(preview || done)}>
    <summary><strong>Upload a roster</strong></summary>
    <div className="logbook-form">
      <p>
        Save your spreadsheet as CSV with a header row: Email, Full name, Matric number, Department, Session, and optionally Course.
        {" "}<a href={template} download="siwit-roster-template.csv">Download a template</a>.
      </p>
      <label>Roster file (CSV)<input type="file" accept=".csv,text/csv" onChange={(e) => void readFile(e)} /></label>
      <label>Session for rows that leave it blank (optional)
        <input value={defaultSession} onChange={(e) => { setDefaultSession(e.target.value); setPreview(null); }} placeholder="2026/2027" />
      </label>
      {error && <p role="alert" className="logbook-error">{error}</p>}
      {preview && <div role="status" className="school-preview">
        <p><b>{preview.ready}</b> student{preview.ready === 1 ? "" : "s"} from {fileName} ready to add.</p>
        {problems(preview)}
      </div>}
      {done && <div role="status" className="school-preview">
        <p className="logbook-ok">Added {done.added} student{done.added === 1 ? "" : "s"}. They can now sign in with their email to open their logbook.</p>
        {problems(done)}
      </div>}
      <div className="account-actions">
        {!preview && <button className="account-button" type="button" disabled={busy || !csv} onClick={() => void run(true)}>{busy ? "Checking…" : "Check file"}</button>}
        {preview && preview.ready > 0 && <button className="account-button" type="button" disabled={busy} onClick={() => void run(false)}>{busy ? "Adding…" : `Add ${preview.ready} student${preview.ready === 1 ? "" : "s"}`}</button>}
        {preview && <button className="account-button secondary" type="button" disabled={busy} onClick={() => setPreview(null)}>Cancel</button>}
      </div>
    </div>
  </details>;
}

function Roster({ students, reload }: { students: Student[]; reload: () => Promise<void> }) {
  const [filter, setFilter] = useState("");
  const shown = students.filter((s) => {
    const needle = filter.trim().toLowerCase();
    return !needle || [s.full_name, s.email, s.student_number, s.department].some((v) => v?.toLowerCase().includes(needle));
  });
  if (students.length === 0) {
    return <div className="account-panel"><strong>No students yet</strong><p>Add students one at a time or upload your roster. Each student then signs in with the email you added.</p></div>;
  }
  return <section className="logbook-weeks" aria-label="Students">
    <label className="school-filter">Find a student<input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Name, email, matric number or department" /></label>
    {shown.map((student) => <StudentRow key={student.id} student={student} reload={reload} />)}
    {shown.length === 0 && <p>No students match “{filter}”.</p>}
  </section>;
}

function StudentRow({ student, reload }: { student: Student; reload: () => Promise<void> }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function remove() {
    if (!window.confirm(`Remove ${student.full_name ?? student.email} from your roster?`)) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/school", { action: "removeStudent", studentId: student.id });
      await reload();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  }

  return <details className="account-panel logbook-week">
    <summary>
      <span>{student.full_name ?? student.email}<small className="school-sub">{[student.student_number, student.department].filter(Boolean).join(" · ")}</small></span>
      <span className={`logbook-state school-${student.status}`}>{STUDENT_STATUS_LABEL[student.status]}</span>
    </summary>
    <p>{student.email}{student.session ? ` · ${student.session}` : ""}</p>
    {student.placements.length === 0 && student.claim_status !== "claimed" && <>
      <p>This student hasn&apos;t signed in yet. Ask them to sign in to SIWIT with {student.email}.</p>
      {error && <p role="alert" className="logbook-error">{error}</p>}
      <div className="account-actions"><button className="account-button secondary" type="button" disabled={busy} onClick={() => void remove()}>Remove from roster</button></div>
    </>}
    {student.placements.length === 0 && student.claim_status === "claimed" && <p>Signed in, but no workplace supervisor has accepted their code yet.</p>}
    {student.placements.map((placement) => <div key={placement.id} className="school-placement">
      <p>
        <b>{placement.workplace_name}</b>, {placement.workplace_address}. {formatDate(placement.start_date)} to {formatDate(placement.end_date)}.
        {" "}Supervisor: {placement.supervisor_name ?? placement.supervisor_email}.
      </p>
      <p className="school-summary">
        {placement.employer_name
          ? <>Employer verified by SIWIT: {placement.employer_name} (CAC {formatCac(placement.employer_cac ?? "")}).</>
          : <>Employer not verified yet. The supervisor&apos;s business can register on SIWIT and list them.</>}
      </p>
      <p className="school-summary">
        {placement.summary.signed} signed · {placement.summary.waiting} waiting · {placement.summary.returned} returned · {placement.summary.missing} missing, of {placement.summary.total} weeks
      </p>
      <p><Link href={`/account/logbook/print?placement=${placement.id}`}>Print or save this logbook as a PDF</Link></p>
      <WeekList weeks={placement.weeks} />
    </div>)}
  </details>;
}
