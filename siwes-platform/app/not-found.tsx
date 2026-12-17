import type { Metadata } from "next";
import Link from "next/link";
import AccountShell from "./account/account-shell";

export const metadata: Metadata = {
  title: "Page not found | SIWIT app",
  robots: { index: false },
};

/** Shown for any address SIWIT doesn't have, in the site's own look. */
export default function NotFound() {
  return <AccountShell>
    <div className="account-card">
      <span className="site-overline">Page not found</span>
      <h1>We couldn&apos;t find that page</h1>
      <p>The link may be old or mistyped. Your logbook and records are safe.</p>
      <div className="account-actions">
        <Link className="account-button" href="/">Go to the home page</Link>
        <Link className="account-button secondary" href="/account">Open your account</Link>
      </div>
    </div>
  </AccountShell>;
}
