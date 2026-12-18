"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { BUSINESS_STATUS_LABEL, formatCac, type BusinessStatus } from "../../../lib/business";
import { formatDate } from "../logbook/logbook-workspace";
import { signInHere } from "../../../lib/sign-in-path";

type Business = {
  id: string; name: string; cac_number: string; address: string; phone: string; owner_email: string;
  status: BusinessStatus; review_note: string; created_at: string; sites: number; supervisors: number;
  siteList: { name: string; address: string }[];
};
type Mode = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; businesses: Business[] };

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined
    ? { cache: "no-store" }
    : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Something went wrong. Please try again.");
  return json as T;
}

/** The placement desk's list of businesses: check each one by hand, then verify or reject it. */
export default function BusinessesDesk() {
  const { isLoaded, isSignedIn } = useUser();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>({ kind: "loading" });

  const load = useCallback(async () => {
    try {
      setMode({ kind: "ready", businesses: (await api<{ businesses: Business[] }>("/api/business?view=admin")).businesses });
    } catch (error) {
      setMode({ kind: "error", message: (error as Error).message });
    }
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) { router.replace(signInHere()); return; }
    void load();
  }, [isLoaded, isSignedIn, router, load]);

  const back = <p className="account-note"><Link href="/account">Back to your account</Link></p>;
  if (mode.kind === "loading") return <div className="account-card school-card"><h1>Businesses</h1><p aria-live="polite">Loading…</p></div>;
  if (mode.kind === "error") {
    return <div className="account-card school-card">
      <h1>Businesses</h1>
      <div className="account-panel" role="alert"><strong>We couldn&apos;t load the businesses.</strong><p>{mode.message}</p></div>
      {back}
    </div>;
  }
  const waiting = mode.businesses.filter((b) => b.status === "pending").length;
  return <div className="account-card school-card">
    <span className="site-overline">Placement desk</span>
    <h1>Businesses</h1>
    <p>
      {waiting === 0 ? "No business is waiting to be checked." : `${waiting} business${waiting === 1 ? " is" : "es are"} waiting to be checked.`}
      {" "}Before verifying, look the CAC number up on the CAC public search and confirm the name matches, then call the phone number to confirm the address.
    </p>
    <div className="school-table">{mode.businesses.map((business) => <BusinessRow key={business.id} business={business} reload={load} />)}</div>
    {back}
  </div>;
}

function BusinessRow({ business, reload }: { business: Business; reload: () => Promise<void> }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function decide(action: "verifyBusiness" | "rejectBusiness") {
    if (!window.confirm(`${action === "verifyBusiness" ? "Verify" : "Reject"} ${business.name}?`)) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/business", { action, businessId: business.id, note });
      await reload();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  }

  return <div className="account-panel">
    <div className="school-row-head">
      <span>{business.name}<small className="school-sub">CAC {formatCac(business.cac_number)} · {business.owner_email} · {business.phone} · registered {formatDate(business.created_at)}</small></span>
      <span className={`logbook-state ${business.status === "verified" ? "signed" : business.status === "rejected" ? "returned" : "waiting"}`}>{BUSINESS_STATUS_LABEL[business.status]}</span>
    </div>
    <p>{business.address}</p>
    <p className="school-summary">{business.sites} site{business.sites === 1 ? "" : "s"}: {business.siteList.map((site) => `${site.name} (${site.address})`).join("; ")}. {business.supervisors} supervisor{business.supervisors === 1 ? "" : "s"} listed.</p>
    {business.review_note && <p>Note: {business.review_note}</p>}
    <label className="logbook-form">Note for the business (needed to reject or withdraw)
      <textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
    </label>
    {error && <p role="alert" className="logbook-error">{error}</p>}
    <div className="account-actions">
      {business.status !== "verified" && <button className="account-button" type="button" disabled={busy} onClick={() => void decide("verifyBusiness")}>Verify</button>}
      {business.status !== "rejected" && <button className="account-button secondary" type="button" disabled={busy} onClick={() => void decide("rejectBusiness")}>{business.status === "verified" ? "Withdraw verification" : "Reject"}</button>}
    </div>
  </div>;
}
