"use client";

import { useEffect, useMemo, useState } from "react";
import {
  INSTITUTION_TYPES,
  loadDemoWaitlist,
  saveDemoWaitlist,
  type BusinessDetails,
  type SchoolDetails,
  type WaitlistEntry,
  type WaitlistStatus,
} from "@/lib/waitlist";

const STATUS_LABELS: Record<WaitlistStatus, string> = {
  pending: "New",
  contacted: "Contacted",
  onboarding: "Setting up",
  onboarded: "Onboarded",
  declined: "Declined",
};

type Filter = "all" | "school" | "business";

function formatDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
}

function Summary({ entry }: { entry: WaitlistEntry }) {
  if (entry.kind === "school") {
    const s = entry.details as SchoolDetails;
    return <span>{INSTITUTION_TYPES[s.institutionType] ?? s.institutionType} · ~{s.studentsPerCohort.toLocaleString()} students · starts {s.siwesStartMonth}</span>;
  }
  const b = entry.details as BusinessDetails;
  return <span>{b.industry} · {b.branchCount} location{b.branchCount === 1 ? "" : "s"} · up to {b.studentCapacity} students{b.headOfficeAddress ? <><br />{b.headOfficeAddress}</> : null}</span>;
}

type Source = "loading" | "live" | "demo";

/**
 * Placement desk inbox for waitlist entries. A signed-in platform admin sees the
 * live entries from GET /api/waitlist. Anyone else (the sample admin preview)
 * sees entries saved in this browser by /waitlist in demo mode.
 */
export default function AdminWaitlist() {
  const [entries, setEntries] = useState<WaitlistEntry[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [source, setSource] = useState<Source>("loading");
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/waitlist", { cache: "no-store" });
        if (res.ok) {
          const body = await res.json() as { entries: WaitlistEntry[] };
          if (!cancelled) { setEntries(body.entries); setSource("live"); }
          return;
        }
      } catch {
        // Fall through to the browser's demo entries.
      }
      if (!cancelled) { setEntries(loadDemoWaitlist()); setSource("demo"); }
    })();
    return () => { cancelled = true; };
  }, []);

  const shown = useMemo(
    () => entries.filter((e) => filter === "all" || e.kind === filter),
    [entries, filter],
  );
  const count = (kind: Filter) => entries.filter((e) => kind === "all" || e.kind === kind).length;
  const pending = entries.filter((e) => e.status === "pending").length;

  async function setStatus(id: string, status: WaitlistStatus) {
    const previous = entries;
    const next = entries.map((e) => (e.id === id ? { ...e, status } : e));
    setEntries(next);
    setSaveError(null);
    if (source !== "live") {
      saveDemoWaitlist(next);
      return;
    }
    try {
      const res = await fetch("/api/waitlist", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) throw new Error(String(res.status));
    } catch {
      setEntries(previous);
      setSaveError("Couldn't save that status. Check your connection and try again.");
    }
  }

  return <div className="admin-panel">
    <div className="admin-panel-head">
      <div>
        <span className="eyebrow">Placement desk</span>
        <h2>Waitlist</h2>
        <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>
          {source === "loading" ? "Loading…" : <>{pending} new · Call or WhatsApp each contact, verify the organisation, then set up their account.</>}
        </p>
        <p style={{ margin: "4px 0 0", fontSize: 12, color: "var(--muted)" }}>
          {source === "live" && "Live entries from the SIWIT database."}
          {source === "demo" && <>Sample mode: entries saved in this browser. <a href="/account/sign-in" style={{ color: "var(--ink)", fontWeight: 800 }}>Sign in as an admin</a> to see live entries.</>}
        </p>
        {saveError && <p role="alert" style={{ margin: "6px 0 0", fontSize: 13, color: "var(--red-deep)", fontWeight: 700 }}>{saveError}</p>}
      </div>
      <div className="admin-queue-filters">
        {(["all", "school", "business"] as Filter[]).map((f) => (
          <button key={f} className={`admin-filter-pill ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)}>
            {f === "all" ? "All" : f === "school" ? "Schools" : "Businesses"} ({count(f)})
          </button>
        ))}
      </div>
    </div>

    {shown.length === 0 ? (
      <p style={{ fontSize: 14, color: "var(--muted)" }}>
        {source === "live"
          ? "No waitlist entries yet. New sign-ups from the website appear here."
          : <>No waitlist entries yet. Entries sent from <a href="/waitlist" style={{ color: "var(--ink)", fontWeight: 800 }}>/waitlist</a> in this browser appear here.</>}
      </p>
    ) : (
      <div className="admin-table-container">
        <table className="admin-table">
          <thead>
            <tr><th>Organisation</th><th>Contact</th><th>Location</th><th>Received</th><th>Status</th></tr>
          </thead>
          <tbody>
            {shown.map((e) => (
              <tr key={e.id}>
                <td>
                  <strong>{e.organisationName}</strong>
                  <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 4 }}>
                    {e.kind === "school" ? "School" : "Business"} · <Summary entry={e} />
                  </div>
                  {e.notes && <div style={{ fontSize: 12, marginTop: 6 }}>“{e.notes}”</div>}
                </td>
                <td>
                  {e.contact.name}<div style={{ fontSize: 12, color: "var(--muted)" }}>{e.contact.role}</div>
                  <div style={{ fontSize: 12 }}><a href={`tel:${e.contact.phone}`}>{e.contact.phone}</a></div>
                  <div style={{ fontSize: 12 }}>
                    <a href={`mailto:${e.contact.email}`}>{e.contact.email}</a>
                    {!e.officialEmailDomain && <span title="Free webmail address. Verify the organisation another way." style={{ marginLeft: 6, color: "var(--red-deep)", fontWeight: 800 }}>webmail</span>}
                  </div>
                </td>
                <td>{e.city}, {e.state}</td>
                <td style={{ whiteSpace: "nowrap" }}>{formatDate(e.createdAt)}</td>
                <td>
                  <select aria-label={`Status for ${e.organisationName}`} value={e.status} onChange={(ev) => setStatus(e.id, ev.target.value as WaitlistStatus)}>
                    {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </div>;
}
