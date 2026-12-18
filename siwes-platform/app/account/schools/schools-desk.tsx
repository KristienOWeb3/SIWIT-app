"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { formatDate } from "../logbook/logbook-workspace";
import { signInHere } from "../../../lib/sign-in-path";

type School = {
  id: string;
  name: string;
  domain: string;
  applicant_email: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  students: number;
};

type Mode = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; schools: School[] };

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined
    ? { cache: "no-store" }
    : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Something went wrong. Please try again.");
  return json as T;
}

const STATUS_LABEL: Record<School["status"], string> = { pending: "Waiting", approved: "Approved", rejected: "Rejected" };

/** The placement desk's list of schools: approve each school that registered itself. */
export default function SchoolsDesk() {
  const { isLoaded, isSignedIn } = useUser();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>({ kind: "loading" });

  const load = useCallback(async () => {
    try {
      setMode({ kind: "ready", schools: (await api<{ schools: School[] }>("/api/school?view=admin")).schools });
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
  if (mode.kind === "loading") return <div className="account-card school-card"><h1>Schools</h1><p aria-live="polite">Loading…</p></div>;
  if (mode.kind === "error") {
    return <div className="account-card school-card">
      <h1>Schools</h1>
      <div className="account-panel" role="alert"><strong>We couldn&apos;t load the schools.</strong><p>{mode.message}</p></div>
      {back}
    </div>;
  }
  const waiting = mode.schools.filter((s) => s.status === "pending");
  return <div className="account-card school-card">
    <span className="site-overline">Placement desk</span>
    <h1>Schools</h1>
    <p>
      {waiting.length === 0 ? "No school is waiting for approval." : `${waiting.length} school${waiting.length === 1 ? " is" : "s are"} waiting for approval.`}
      {" "}Before approving, check that the email domain really belongs to the school, for example on the school&apos;s own website.
    </p>
    <div className="school-table">
      {mode.schools.map((school) => <SchoolRow key={school.id} school={school} reload={load} />)}
    </div>
    {back}
  </div>;
}

function SchoolRow({ school, reload }: { school: School; reload: () => Promise<void> }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function decide(action: "approveSchool" | "rejectSchool") {
    const verb = action === "approveSchool" ? "Approve" : "Reject";
    if (!window.confirm(`${verb} ${school.name}?`)) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/school", { action, institutionId: school.id });
      await reload();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  }

  return <div className="account-panel">
    <div className="school-row-head">
      <span>{school.name}<small className="school-sub">{school.domain} · asked by {school.applicant_email} on {formatDate(school.created_at)}</small></span>
      <span className={`logbook-state ${school.status === "approved" ? "signed" : school.status === "rejected" ? "returned" : "waiting"}`}>{STATUS_LABEL[school.status]}</span>
    </div>
    {school.status === "approved" && <p>{school.students} student{school.students === 1 ? "" : "s"} on the roster.</p>}
    {error && <p role="alert" className="logbook-error">{error}</p>}
    {school.status === "pending" && <div className="account-actions">
      <button className="account-button" type="button" disabled={busy} onClick={() => void decide("approveSchool")}>Approve</button>
      <button className="account-button secondary" type="button" disabled={busy} onClick={() => void decide("rejectSchool")}>Reject</button>
    </div>}
  </div>;
}
