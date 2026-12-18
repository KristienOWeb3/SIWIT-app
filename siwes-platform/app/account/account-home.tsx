"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useClerk, useUser } from "@clerk/nextjs";
import { signInHere } from "../../lib/sign-in-path";

type Membership = { role: string; institution_id: string; full_name: string | null };
type Session = {
  email: string;
  platformAdmin: boolean;
  membership: Membership | null;
  memberships: Membership[];
  institution: { name: string } | null;
};

type State =
  | { kind: "loading" }
  | { kind: "ready"; session: Session }
  | { kind: "conflict"; message: string }
  | { kind: "error" };

const ROLE_LABELS: Record<string, string> = {
  student: "Student",
  institution_admin: "University staff",
  supervisor: "Workplace supervisor",
  reviewer: "Reviewer",
};

/** Works out what a signed-in person can open, from the server's record of them. */
export default function AccountHome() {
  const { isLoaded, isSignedIn, user } = useUser();
  const { signOut } = useClerk();
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      router.replace(signInHere());
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/session", { cache: "no-store" });
        const body = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok) setState({ kind: "ready", session: body as Session });
        else if (res.status === 409) setState({ kind: "conflict", message: body.error ?? "This email has conflicting roles." });
        else setState({ kind: "error" });
      } catch {
        if (!cancelled) setState({ kind: "error" });
      }
    })();
    return () => { cancelled = true; };
  }, [isLoaded, isSignedIn, router, attempt]);

  const email = user?.primaryEmailAddress?.emailAddress;
  const signOutButton = <button className="account-button secondary" type="button" onClick={() => signOut({ redirectUrl: "/" })}>Sign out</button>;

  if (!isLoaded || !isSignedIn || state.kind === "loading") {
    return <div className="account-card"><h1>Your account</h1><p aria-live="polite">Checking your access…</p></div>;
  }

  if (state.kind === "error") {
    return <div className="account-card">
      <h1>Your account</h1>
      <div className="account-panel" role="alert">
        <strong>We couldn&apos;t load your account.</strong>
        <p>This is usually brief. Try again in a moment.</p>
        <div className="account-actions">
          <button className="account-button" type="button" onClick={() => { setState({ kind: "loading" }); setAttempt((n) => n + 1); }}>Try again</button>
          {signOutButton}
        </div>
      </div>
    </div>;
  }

  if (state.kind === "conflict") {
    return <div className="account-card">
      <h1>Your account</h1>
      <div className="account-panel" role="alert">
        <strong>This email can&apos;t be used for two roles.</strong>
        <p>{state.message}</p>
        <div className="account-actions">{signOutButton}</div>
      </div>
    </div>;
  }

  const { session } = state;
  return <div className="account-card">
    <span className="site-overline">Signed in</span>
    <h1>Your account</h1>
    <p>{email ?? session.email}</p>

    {session.platformAdmin && <div className="account-panel">
      <strong>Placement desk</strong>
      <p>You&apos;re a SIWIT platform admin. Review waitlist sign-ups and follow up with each organisation.</p>
      <div className="account-actions">
        <Link className="account-button" href="/account/schools">Review schools</Link>
        <Link className="account-button secondary" href="/account/businesses">Review businesses</Link>
        <Link className="account-button secondary" href="/admin?tab=waitlist">Open the waitlist</Link>
        {signOutButton}
      </div>
    </div>}

    {!session.platformAdmin && session.memberships.length > 0 && <div className="account-panel">
      <strong>{session.institution?.name ?? "Your organisation"}</strong>
      <p>
        {session.memberships.map((m) => ROLE_LABELS[m.role] ?? m.role).join(", ")}.
        {session.membership && ["student", "institution_admin", "reviewer"].includes(session.membership.role)
          ? ""
          : " Your workspace is being connected to SIWIT's live records. We'll email you when it's ready."}
      </p>
      <div className="account-actions">
        {session.membership?.role === "student" && <Link className="account-button" href="/account/logbook">Open your logbook</Link>}
        {(session.membership?.role === "institution_admin" || session.membership?.role === "reviewer") && <Link className="account-button" href="/account/school">Open your school</Link>}
        {signOutButton}
      </div>
    </div>}

    {!session.platformAdmin && session.memberships.length === 0 && <div className="account-panel">
      <strong>No SIWIT access for this email yet</strong>
      <p>Students: ask your school&apos;s SIWES office to add this email to the roster. Supervisors: ask your employer to invite this email. Universities and workplaces can join the pilot.</p>
      <div className="account-actions">
        <Link className="account-button" href="/waitlist">Join the pilot</Link>
        {signOutButton}
      </div>
      <p className="account-note">Supervising a student on SIWIT? <Link href="/account/logbook">Enter their supervision code</Link>.</p>
      <p className="account-note">Running SIWES for a university? <Link href="/account/school">Register your school</Link> with your official school email.</p>
      <p className="account-note">Taking SIWES students at your business? <Link href="/account/business">Register your business</Link> with its CAC number.</p>
    </div>}
  </div>;
}
