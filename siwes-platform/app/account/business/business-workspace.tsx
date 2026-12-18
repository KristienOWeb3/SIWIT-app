"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { BUSINESS_STATUS_LABEL, formatCac, type BusinessStatus } from "../../../lib/business";
import { signInHere } from "../../../lib/sign-in-path";

type Business = { id: string; name: string; cac_number: string; address: string; phone: string; status: BusinessStatus; review_note: string };
type Site = { id: string; name: string; address: string };
type Supervisor = { id: string; site_id: string; email: string; full_name: string };
type Mine = { business: Business | null; sites: Site[]; supervisors: Supervisor[] };
type Mode = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; data: Mine };

async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined
    ? { cache: "no-store" }
    : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Something went wrong. Please try again.");
  return json as T;
}

/** A business's own page: register once, then list sites and the supervisors at each. */
export default function BusinessWorkspace() {
  const { isLoaded, isSignedIn } = useUser();
  const router = useRouter();
  const [mode, setMode] = useState<Mode>({ kind: "loading" });

  const load = useCallback(async () => {
    try {
      setMode({ kind: "ready", data: await api<Mine>("/api/business?view=mine") });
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
  if (mode.kind === "loading") return <div className="account-card school-card"><h1>Your business</h1><p aria-live="polite">Loading…</p></div>;
  if (mode.kind === "error") {
    return <div className="account-card school-card">
      <h1>Your business</h1>
      <div className="account-panel" role="alert"><strong>We couldn&apos;t load your business.</strong><p>{mode.message}</p></div>
      {back}
    </div>;
  }
  const { business, sites, supervisors } = mode.data;
  if (!business) return <div className="account-card school-card"><RegisterBusiness reload={load} />{back}</div>;

  return <div className="account-card school-card">
    <span className="site-overline">Employer</span>
    <h1>{business.name}</h1>
    <div className="account-panel" role="status">
      <div className="school-row-head">
        <span>CAC {formatCac(business.cac_number)}<small className="school-sub">{business.address} · {business.phone}</small></span>
        <span className={`logbook-state ${business.status === "verified" ? "signed" : business.status === "rejected" ? "returned" : "waiting"}`}>{BUSINESS_STATUS_LABEL[business.status]}</span>
      </div>
      {business.status === "pending" && <p>SIWIT checks your CAC number and address, usually by phone. You can add sites and supervisors now; schools see your business as verified once the check is done.</p>}
      {business.status === "verified" && <p>Schools see your business as a verified employer on every placement your listed supervisors sign.</p>}
      {business.status === "rejected" && <p>SIWIT couldn&apos;t verify this business{business.review_note ? `: ${business.review_note}` : "."} Contact SIWIT to sort it out.</p>}
    </div>
    {business.status !== "rejected" && <>
      {sites.map((site) => <SiteCard key={site.id} site={site} supervisors={supervisors.filter((s) => s.site_id === site.id)} reload={load} />)}
      <AddSite reload={load} />
    </>}
    {back}
  </div>;
}

function useAction(reload: () => Promise<void>) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function run(body: unknown, after?: () => void) {
    setBusy(true);
    setError("");
    try {
      await api("/api/business", body);
      after?.();
      await reload();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return { error, busy, run };
}

function RegisterBusiness({ reload }: { reload: () => Promise<void> }) {
  const [form, setForm] = useState({ name: "", cacNumber: "", address: "", phone: "" });
  const [sites, setSites] = useState([{ name: "Head office", address: "" }]);
  const { error, busy, run } = useAction(reload);
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value }) });

  return <form className="logbook-form" onSubmit={(event) => { event.preventDefault(); void run({ action: "register", ...form, sites }); }}>
    <span className="site-overline">Employer</span>
    <h1>Register your business</h1>
    <p>Register once, with the details on your CAC certificate. SIWIT checks them by hand before schools see your business as verified.</p>
    <label>Business name, as on the CAC certificate<input required maxLength={160} {...field("name")} /></label>
    <label>CAC registration number<input required placeholder="RC 1234567" autoCapitalize="characters" {...field("cacNumber")} /></label>
    <label>Registered address<input required maxLength={300} {...field("address")} /></label>
    <label>Phone number SIWIT can call<input required type="tel" placeholder="+234 803 000 0000" {...field("phone")} /></label>
    <strong>Where students work</strong>
    {sites.map((site, index) => <div key={index} className="logbook-row">
      <label>Site name<input required maxLength={120} value={site.name} onChange={(e) => setSites(sites.map((s, i) => i === index ? { ...s, name: e.target.value } : s))} /></label>
      <label>Street address<input required maxLength={300} value={site.address} onChange={(e) => setSites(sites.map((s, i) => i === index ? { ...s, address: e.target.value } : s))} /></label>
    </div>)}
    <div className="account-actions">
      <button className="account-button secondary" type="button" onClick={() => setSites([...sites, { name: "", address: "" }])}>Add another site</button>
      {sites.length > 1 && <button className="account-button secondary" type="button" onClick={() => setSites(sites.slice(0, -1))}>Remove the last site</button>}
    </div>
    {error && <p role="alert" className="logbook-error">{error}</p>}
    <div className="account-actions"><button className="account-button" disabled={busy}>{busy ? "Registering…" : "Register business"}</button></div>
  </form>;
}

function SiteCard({ site, supervisors, reload }: { site: Site; supervisors: Supervisor[]; reload: () => Promise<void> }) {
  const [form, setForm] = useState({ fullName: "", email: "" });
  const { error, busy, run } = useAction(reload);
  return <section className="account-panel">
    <strong>{site.name}</strong>
    <p>{site.address}</p>
    {supervisors.length === 0 && <p>No supervisors listed yet. Add each person who signs students&apos; weeks here, with the email they use on SIWIT.</p>}
    {supervisors.length > 0 && <ul className="school-problems">{supervisors.map((supervisor) => <li key={supervisor.id}>
      {supervisor.full_name} · {supervisor.email}{" "}
      <button className="account-button secondary" type="button" disabled={busy} onClick={() => {
        if (window.confirm(`Remove ${supervisor.full_name} from ${site.name}?`)) void run({ action: "removeSupervisor", supervisorId: supervisor.id });
      }}>Remove</button>
    </li>)}</ul>}
    <form className="logbook-row" onSubmit={(event) => { event.preventDefault(); void run({ action: "addSupervisor", siteId: site.id, ...form }, () => setForm({ fullName: "", email: "" })); }}>
      <label>Supervisor&apos;s full name<input required maxLength={120} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></label>
      <label>Their email<input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
      <div className="account-actions"><button className="account-button" disabled={busy}>Add supervisor</button></div>
    </form>
    {error && <p role="alert" className="logbook-error">{error}</p>}
  </section>;
}

function AddSite({ reload }: { reload: () => Promise<void> }) {
  const [form, setForm] = useState({ name: "", address: "" });
  const { error, busy, run } = useAction(reload);
  return <form className="account-panel logbook-form" onSubmit={(event) => { event.preventDefault(); void run({ action: "addSite", ...form }, () => setForm({ name: "", address: "" })); }}>
    <strong>Add a site</strong>
    <div className="logbook-row">
      <label>Site name<input required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Onitsha branch" /></label>
      <label>Street address<input required maxLength={300} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></label>
    </div>
    {error && <p role="alert" className="logbook-error">{error}</p>}
    <div className="account-actions"><button className="account-button" disabled={busy}>Add site</button></div>
  </form>;
}
