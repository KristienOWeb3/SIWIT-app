"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import {
  INSTITUTION_TYPES,
  MONTHS,
  NIGERIAN_STATES,
  buildWaitlistEntries,
  isDuplicateEntry,
  loadDemoWaitlist,
  saveDemoWaitlist,
  validateWaitlist,
  type FieldErrors,
  type WaitlistChoice,
} from "@/lib/waitlist";

type Done = { saved: number; alreadyListed: number; demo: boolean };

const CHOICES: { id: WaitlistChoice; title: string; body: string }[] = [
  { id: "school", title: "School", body: "University, polytechnic or college sending students on SIWES." },
  { id: "business", title: "Business", body: "A company or organisation that can host students for training." },
  { id: "both", title: "Both", body: "For example a university-owned business or a teaching hospital." },
];

function Field({ name, label, hint, errors, children }: {
  name: string; label: string; hint?: string; errors: FieldErrors; children: React.ReactNode;
}) {
  const error = errors[name];
  return <label className={`waitlist-field${error ? " has-error" : ""}`}>
    <span className="waitlist-label">{label}</span>
    {children}
    {hint && !error && <small>{hint}</small>}
    {error && <small className="waitlist-error" id={`${name}-error`}>{error}</small>}
  </label>;
}

function readForm(form: HTMLFormElement, choice: WaitlistChoice | null) {
  const f = new FormData(form);
  const get = (key: string) => String(f.get(key) ?? "");
  return {
    choice: choice ?? undefined,
    contact: { name: get("contact.name"), role: get("contact.role"), email: get("contact.email"), phone: get("contact.phone") },
    school: {
      name: get("school.name"), institutionType: get("school.institutionType"), state: get("school.state"),
      city: get("school.city"), studentsPerCohort: get("school.studentsPerCohort"), siwesStartMonth: get("school.siwesStartMonth"),
    },
    business: {
      name: get("business.name"), industry: get("business.industry"), state: get("business.state"), city: get("business.city"),
      headOfficeAddress: get("business.headOfficeAddress"), branchCount: get("business.branchCount"),
      studentCapacity: get("business.studentCapacity"),
    },
    notes: get("notes"),
    consent: f.get("consent") === "on",
    website: get("website"),
  };
}

export default function WaitlistForm() {
  const [choice, setChoice] = useState<WaitlistChoice | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);

  function pick(next: WaitlistChoice) {
    setChoice(next);
    setErrors((e) => { const { choice: _ignored, ...rest } = e; return rest; });
  }

  const showSchool = choice === "school" || choice === "both";
  const showBusiness = choice === "business" || choice === "both";

  function focusFirstError(form: HTMLFormElement, fieldErrors: FieldErrors) {
    const first = Object.keys(fieldErrors)[0];
    if (!first) return;
    const el = first === "choice"
      ? form.querySelector<HTMLElement>("input[name='choice']")
      : form.querySelector<HTMLElement>(`[name='${first}']`);
    el?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = readForm(form, choice);

    // Check in the browser first so people see every problem at once.
    const local = validateWaitlist(input);
    if (!local.ok && !local.spam) {
      setErrors(local.errors);
      setMessage("Check the highlighted fields.");
      focusFirstError(form, local.errors);
      return;
    }

    setBusy(true);
    setErrors({});
    setMessage("");
    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const result = await response.json().catch(() => ({}));

      if (response.status === 503 && result.demo && local.ok) {
        // No database configured: keep the entry in this browser so the admin preview can show it.
        const existing = loadDemoWaitlist();
        const entries = buildWaitlistEntries(local, crypto.randomUUID(), () => crypto.randomUUID());
        const fresh = entries.filter((entry) => !isDuplicateEntry(existing, entry));
        saveDemoWaitlist([...fresh, ...existing]);
        setDone({ saved: fresh.length, alreadyListed: entries.length - fresh.length, demo: true });
        return;
      }
      if (!response.ok) {
        if (result.fields) {
          setErrors(result.fields);
          focusFirstError(form, result.fields);
        }
        setMessage(result.error ?? "Could not join the waitlist. Try again shortly.");
        return;
      }
      setDone({ saved: result.entries ?? 0, alreadyListed: result.alreadyListed ?? 0, demo: false });
    } catch {
      setMessage("Could not reach SIWIT. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    const onlyRepeat = done.saved === 0 && done.alreadyListed > 0;
    return <div className="waitlist-card waitlist-done" role="status">
      <span className="site-overline">{onlyRepeat ? "Already on the list" : "You're on the list"}</span>
      <h2>{onlyRepeat ? "We already have your details." : "Thank you. We'll be in touch."}</h2>
      <p>{onlyRepeat
        ? "This organisation and email are already on the waitlist, so we didn't add them twice. The placement desk will contact you."
        : "The placement desk will call or WhatsApp you to verify your details and set up your account."}</p>
      {done.alreadyListed > 0 && !onlyRepeat && <p>One of your entries was already on the list, so we kept the original.</p>}
      {done.demo && <p className="site-note">Demo mode: this entry is saved only in this browser. You can see it in the <Link href="/admin">admin preview</Link> under Waitlist.</p>}
      <div className="site-subnav"><Link href="/">Back to home</Link><button type="button" onClick={() => { setDone(null); setChoice(null); }}>Add another organisation</button></div>
    </div>;
  }

  const err = (name: string) => errors[name] ? { "aria-invalid": true, "aria-describedby": `${name}-error` } : {};

  // method="post" so a submit before hydration never puts personal details in the URL.
  return <form className="waitlist-card" method="post" onSubmit={submit} noValidate>
    <fieldset className="waitlist-section">
      <legend><span className="waitlist-step">1</span>Who are you registering?</legend>
      <div className="waitlist-choices" role="radiogroup" aria-describedby={errors.choice ? "choice-error" : undefined}>
        {CHOICES.map((c) => <label key={c.id} className={`waitlist-choice${choice === c.id ? " selected" : ""}`}>
          {/* onClick as well as onChange: a radio tapped before hydration is already checked
              in the DOM, so a second tap fires no change event. */}
          <input type="radio" name="choice" value={c.id} checked={choice === c.id} onChange={() => pick(c.id)} onClick={() => pick(c.id)} />
          <strong>{c.title}</strong><span>{c.body}</span>
        </label>)}
      </div>
      {errors.choice && <small className="waitlist-error" id="choice-error">{errors.choice}</small>}
    </fieldset>

    {choice && <>
      <fieldset className="waitlist-section">
        <legend><span className="waitlist-step">2</span>Your contact details</legend>
        <div className="waitlist-grid">
          <Field name="contact.name" label="Full name" errors={errors}><input name="contact.name" autoComplete="name" {...err("contact.name")} /></Field>
          <Field name="contact.role" label="Your role" hint={showSchool ? "For example SIWES coordinator or registrar" : "For example owner, HR manager"} errors={errors}><input name="contact.role" autoComplete="organization-title" {...err("contact.role")} /></Field>
          <Field name="contact.email" label="Email" hint={showSchool ? "Your official school email helps us verify you faster" : undefined} errors={errors}><input name="contact.email" type="email" autoComplete="email" inputMode="email" {...err("contact.email")} /></Field>
          <Field name="contact.phone" label="Phone or WhatsApp" hint="We'll call or WhatsApp this number" errors={errors}><input name="contact.phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="0803 123 4567" {...err("contact.phone")} /></Field>
        </div>
      </fieldset>

      {showSchool && <fieldset className="waitlist-section">
        <legend><span className="waitlist-step">{choice === "both" ? "3a" : "3"}</span>About the school</legend>
        <div className="waitlist-grid">
          <Field name="school.name" label="Institution name" errors={errors}><input name="school.name" placeholder="Caritas University, Amorji-Nike" {...err("school.name")} /></Field>
          <Field name="school.institutionType" label="Type" errors={errors}><select name="school.institutionType" defaultValue="" {...err("school.institutionType")}><option value="" disabled>Choose type</option>{Object.entries(INSTITUTION_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field name="school.state" label="State" errors={errors}><select name="school.state" defaultValue="" {...err("school.state")}><option value="" disabled>Choose state</option>{NIGERIAN_STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
          <Field name="school.city" label="City or town" errors={errors}><input name="school.city" autoComplete="address-level2" {...err("school.city")} /></Field>
          <Field name="school.studentsPerCohort" label="Students on SIWES each year" hint="A rough number is fine" errors={errors}><input name="school.studentsPerCohort" inputMode="numeric" placeholder="800" {...err("school.studentsPerCohort")} /></Field>
          <Field name="school.siwesStartMonth" label="SIWES usually starts in" errors={errors}><select name="school.siwesStartMonth" defaultValue="" {...err("school.siwesStartMonth")}><option value="" disabled>Choose month</option>{MONTHS.map((m) => <option key={m}>{m}</option>)}</select></Field>
        </div>
      </fieldset>}

      {showBusiness && <fieldset className="waitlist-section">
        <legend><span className="waitlist-step">{choice === "both" ? "3b" : "3"}</span>About the business</legend>
        <div className="waitlist-grid">
          <Field name="business.name" label="Business name" errors={errors}><input name="business.name" autoComplete="organization" {...err("business.name")} /></Field>
          <Field name="business.industry" label="What the business does" hint="For example software, oil and gas, banking, hospital" errors={errors}><input name="business.industry" {...err("business.industry")} /></Field>
          <Field name="business.state" label="State (head office)" errors={errors}><select name="business.state" defaultValue="" {...err("business.state")}><option value="" disabled>Choose state</option>{NIGERIAN_STATES.map((s) => <option key={s}>{s}</option>)}</select></Field>
          <Field name="business.city" label="City or town" errors={errors}><input name="business.city" autoComplete="address-level2" {...err("business.city")} /></Field>
          <div className="waitlist-wide"><Field name="business.headOfficeAddress" label="Head office address (optional)" hint="Street and a nearby landmark. We'll pin every branch on the map with you later." errors={errors}><input name="business.headOfficeAddress" autoComplete="street-address" placeholder="12 Ogui Road, opposite Holy Ghost Cathedral, Enugu" {...err("business.headOfficeAddress")} /></Field></div>
          <Field name="business.branchCount" label="Number of locations" hint="Including the head office" errors={errors}><input name="business.branchCount" inputMode="numeric" placeholder="1" {...err("business.branchCount")} /></Field>
          <Field name="business.studentCapacity" label="Students you could take at once" hint="Across all locations. A rough number is fine" errors={errors}><input name="business.studentCapacity" inputMode="numeric" placeholder="5" {...err("business.studentCapacity")} /></Field>
        </div>
      </fieldset>}

      <fieldset className="waitlist-section">
        <legend><span className="waitlist-step">4</span>Anything else?</legend>
        <Field name="notes" label="Notes (optional)" hint="For example the best time to call" errors={errors}><textarea name="notes" rows={3} maxLength={1000} /></Field>
        <label className="waitlist-honeypot" aria-hidden="true">Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
        <label className={`waitlist-consent${errors.consent ? " has-error" : ""}`}>
          <input type="checkbox" name="consent" {...err("consent")} />
          <span>SIWIT may store these details and contact me by phone, WhatsApp or email about setting up an account. I can ask for them to be deleted at any time.</span>
        </label>
        {errors.consent && <small className="waitlist-error" id="consent-error">{errors.consent}</small>}
      </fieldset>
    </>}

    <div className="waitlist-submit">
      {message && <p className="waitlist-error" role="alert">{message}</p>}
      <button className="site-button site-button-dark" type="submit" disabled={busy || !choice}>{busy ? "Sending…" : "Join the waitlist"}</button>
    </div>
  </form>;
}
