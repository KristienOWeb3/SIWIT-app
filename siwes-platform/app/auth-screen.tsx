"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { loadDemoState } from "@/lib/demo";
import { findAccount, inviteAccount, loadAccounts, routeFor, saveAccounts, signUpAccount, type AccountRole, type DemoAccount } from "@/lib/demo-auth";

type Mode = "sign-in" | "sign-up";
const validEmail = /^\S+@\S+\.\S+$/;

export default function AuthScreen({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [accounts, setAccounts] = useState<DemoAccount[]>([]);
  const [role, setRole] = useState<AccountRole | null>(null);
  const [businessOwner, setBusinessOwner] = useState(false);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [entered, setEntered] = useState("");
  const [message, setMessage] = useState("");
  const [target, setTarget] = useState<DemoAccount | null>(null);

  useEffect(() => {
    setAccounts(loadAccounts());
    try {
      const pending = sessionStorage.getItem("siwit-pending-email");
      if (pending) { setEmail(pending); sessionStorage.removeItem("siwit-pending-email"); }
    } catch { /* Email can be entered again. */ }
  }, []);
  function switchTo(path: "/sign-in" | "/sign-up", address: string) {
    try { sessionStorage.setItem("siwit-pending-email", address); } catch { /* Optional convenience. */ }
    router.push(path);
  }
  function requestCode() {
    const address = email.trim().toLowerCase();
    if (!validEmail.test(address)) { setMessage("Enter a valid email address."); return; }
    const existing = findAccount(accounts, address);
    if (mode === "sign-in") {
      if (!existing) { switchTo("/sign-up", address); return; }
      setTarget(existing);
    } else {
      if (!role) { setMessage("Choose your role first."); return; }
      if (existing) { switchTo("/sign-in", address); return; }
      if (role === "supervisor" && !businessOwner) { setMessage("A workplace owner must add your personal email first. Try supervisor@example.test for this demo."); return; }
      if (role === "student" && !loadDemoState().studentRoster.some((item) => item.email.toLowerCase() === address)) { setMessage("Your school has not added this email to its IT student list. Ask the institution to add it first."); return; }
    }
    const next = String(Math.floor(100000 + Math.random() * 900000));
    setCode(next); setEntered(""); setMessage(`Demo code: ${next}. No email is sent in this prototype.`);
  }
  function finish() {
    if (entered !== code) { setMessage("That code does not match. Use the demo code shown above."); return; }
    let account = target;
    if (mode === "sign-up") {
      const address = email.trim().toLowerCase();
      let next: DemoAccount[] | null = null;
      if (role === "supervisor" && businessOwner) next = inviteAccount(accounts, { email: address, role: "supervisor", name: "Workplace owner", access: "owner" });
      else if (role) next = signUpAccount(accounts, address, role, loadDemoState().studentRoster.map((item) => item.email));
      account = next ? findAccount(next, address) ?? null : null;
      if (!next || !account) { setMessage("This account cannot be created. Check that your school or business has added your email."); return; }
      saveAccounts(next); setAccounts(next);
    }
    if (!account) return;
    try { localStorage.setItem("siwapp-demo-session-v1", JSON.stringify({ role: account.role, email: account.email, access: account.access, branch: account.branch, signedInAt: new Date().toISOString() })); } catch { /* Optional browser persistence. */ }
    router.push(routeFor(account));
  }
  const waiting = code.length > 0;

  return <main className="auth-page auth-redesign">
    <header className="auth-top"><Link href="/" className="auth-wordmark"><span className="auth-brand-mark">S</span> SIWIT app</Link><Link href="/">Back to website</Link></header>
    <div className="auth-body">
      <section className="auth-intro"><span className="eyebrow">SIWIT WORKSPACE</span><h1>One account.<br />Your own view.</h1><p>Keep your training record, student supervision, or institution work in the space made for your role.</p>
        <div className="auth-preview"><div><span>01</span><strong>Receive access</strong><small>Students and staff are added by their institution or business.</small></div><div><span>02</span><strong>Confirm your email</strong><small>This demo shows an on-screen code in place of email delivery.</small></div><div><span>03</span><strong>Return to your work</strong><small>Your email takes you back to its assigned dashboard.</small></div></div>
      </section>
      <section className="auth-card" aria-label="Account access">
        <div className="auth-tabs"><Link href="/sign-in" aria-current={mode === "sign-in" ? "page" : undefined} className={mode === "sign-in" ? "active" : ""}>Sign in</Link><Link href="/sign-up" aria-current={mode === "sign-up" ? "page" : undefined} className={mode === "sign-up" ? "active" : ""}>Sign up</Link></div>
        <div className="auth-card-content"><span className="eyebrow">{mode === "sign-in" ? "WELCOME BACK" : "GET STARTED"}</span><h2>{mode === "sign-in" ? "Sign in with your email" : "Choose your role"}</h2><p className="auth-helper">{mode === "sign-in" ? "We will find the dashboard linked to your address." : "Your institution or business may already have added your email."}</p>
          {mode === "sign-up" && <div className="auth-roles" role="group" aria-label="Choose a role">{(["student", "supervisor", "institution"] as const).map((item) => <button type="button" key={item} aria-pressed={role === item} className={role === item ? "active" : ""} onClick={() => { setRole(item); setMessage(""); }}>{item === "student" ? "Student" : item === "supervisor" ? "Workplace" : "Institution"}</button>)}</div>}
          {mode === "sign-up" && role === "supervisor" && <label className="auth-check"><input type="checkbox" checked={businessOwner} onChange={(event) => setBusinessOwner(event.target.checked)} /><span>I manage the workplace account<small>Otherwise, ask its owner to add your personal email.</small></span></label>}
          <div className="auth-form"><label htmlFor="auth-email">Email address</label><input id="auth-email" type="email" autoComplete="email" value={email} disabled={waiting} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.test" onKeyDown={(event) => { if (event.key === "Enter" && !waiting) requestCode(); }} />
            {waiting && <><label htmlFor="auth-code">Six-digit demo code</label><input id="auth-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={entered} onChange={(event) => setEntered(event.target.value.replace(/\D/g, ""))} placeholder="Enter the code shown below" onKeyDown={(event) => { if (event.key === "Enter") finish(); }} /></>}
            {message && <p className="auth-message" role="status">{message}</p>}
            <button type="button" className="auth-submit" onClick={waiting ? finish : requestCode}>{waiting ? "Open my dashboard" : "Continue with email"}</button>
            {waiting && <button type="button" className="auth-back" onClick={() => { setCode(""); setEntered(""); setMessage(""); }}>Use a different email</button>}
          </div>
          <div className="auth-demo-accounts"><strong>Try a demo account</strong><span>Student: amara@example.test</span><span>Institution owner: school@example.test</span><span>Workplace owner: business@example.test</span><span>Workplace staff: supervisor@example.test</span></div>
        </div>
      </section>
    </div>
    <footer className="auth-footer">Presentation prototype · Fictional accounts · Codes appear on screen</footer>
  </main>;
}
