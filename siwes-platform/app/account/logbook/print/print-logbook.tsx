"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { WEEK_STATE_LABEL, type PilotWeek } from "../../../../lib/pilot";
import { formatDate } from "../logbook-workspace";
import { signInHere } from "../../../../lib/sign-in-path";

type PrintData = {
  today: string;
  printedAt: string;
  placement: {
    id: string;
    start_date: string;
    end_date: string;
    supervisor_name: string | null;
    supervisor_email: string | null;
    workplace_name: string;
    workplace_address: string;
    student_name: string | null;
    department: string | null;
    student_number: string | null;
    course: string | null;
    session: string | null;
    institution_name: string;
    weeks: PilotWeek[];
  };
  signatures: Record<string, string>;
};

type State = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: PrintData };

/** A printable copy of one placement's logbook, built only from saved records. */
export default function PrintLogbook({ placementId }: { placementId: string }) {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch(`/api/pilot?view=print&placement=${encodeURIComponent(placementId)}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (cancelled) return;
      if (res.status === 401) { window.location.href = signInHere(); return; }
      setState(res.ok ? { kind: "ready", data: json as PrintData } : { kind: "error", message: json.error ?? "Could not load this logbook." });
    })().catch(() => { if (!cancelled) setState({ kind: "error", message: "Could not load this logbook. Please try again." }); });
    return () => { cancelled = true; };
  }, [placementId]);

  if (state.kind === "loading") return <main className="print-page"><p>Loading the logbook…</p></main>;
  if (state.kind === "error") return <main className="print-page"><p role="alert">{state.message}</p><p><Link href="/account/logbook">Back to the logbook</Link></p></main>;

  const { placement, signatures, printedAt } = state.data;
  const weeks = placement.weeks.filter((week) => week.entries.length > 0 || week.signoff);
  const signed = weeks.filter((week) => week.signoff?.decision === "approved").length;

  return <main className="print-page">
    <div className="print-tools">
      <Link href="/account/logbook">Back to the logbook</Link>
      <button type="button" onClick={() => window.print()}>Print or save as PDF</button>
    </div>

    <header className="print-header">
      <p className="print-brand">SIWIT app · Student logbook</p>
      <h1>{placement.student_name ?? "Student"}</h1>
      <dl className="print-facts">
        <div><dt>School</dt><dd>{placement.institution_name}</dd></div>
        {placement.student_number && <div><dt>Student number</dt><dd>{placement.student_number}</dd></div>}
        {placement.department && <div><dt>Department</dt><dd>{placement.department}</dd></div>}
        {placement.course && <div><dt>Course</dt><dd>{placement.course}</dd></div>}
        {placement.session && <div><dt>Session</dt><dd>{placement.session}</dd></div>}
        <div><dt>Workplace</dt><dd>{placement.workplace_name}, {placement.workplace_address}</dd></div>
        <div><dt>Period</dt><dd>{formatDate(placement.start_date)} to {formatDate(placement.end_date)}</dd></div>
        <div><dt>Workplace supervisor</dt><dd>{placement.supervisor_name ?? placement.supervisor_email ?? "Not connected yet"}</dd></div>
      </dl>
      <p className="print-summary">{signed} of {placement.weeks.length} weeks signed by the workplace supervisor.</p>
    </header>

    {weeks.length === 0 && <p>No entries have been written yet.</p>}
    {weeks.map((week) => <section key={week.start} className="print-week">
      <h2>Week {week.number} <span>· {formatDate(week.start)} · {WEEK_STATE_LABEL[week.state]}</span></h2>
      <table>
        <thead><tr><th>Date</th><th>Work done</th></tr></thead>
        <tbody>
          {week.entries.length === 0 && <tr><td colSpan={2}>No entries.</td></tr>}
          {week.entries.map((entry) => <tr key={entry.id}><td>{formatDate(entry.entry_date)}</td><td>{entry.description}</td></tr>)}
        </tbody>
      </table>
      <div className="print-signoff">
        {week.signoff
          ? <>
            <div>
              <p><b>{week.signoff.decision === "approved" ? "Signed" : "Returned for changes"}</b> by {week.signoff.signer_name} on {formatDate(week.signoff.signed_at)}</p>
              {week.signoff.remark && <p>Remark: “{week.signoff.remark}”</p>}
            </div>
            {week.signoff.decision === "approved" && (week.signoff.signature_id && signatures[week.signoff.signature_id]
              ? <img src={signatures[week.signoff.signature_id]} alt={`Signature of ${week.signoff.signer_name}`} />
              : <span className="print-nosig">Signed before drawn signatures were added</span>)}
          </>
          : <p>Not signed yet.</p>}
      </div>
    </section>)}

    <footer className="print-footer">
      Printed from SIWIT on {new Date(printedAt).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" })} (Lagos time).
      Every entry, remark and signature above is copied from the saved record; nothing on this page can be edited.
    </footer>
  </main>;
}
