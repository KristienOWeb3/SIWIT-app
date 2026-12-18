import Link from "next/link";

/** A plain line at the top of every sample workspace, so nobody mistakes fictional records for real ones. */
export default function SampleBar() {
  return <p className="sample-bar no-print" role="note">
    <span><strong>Sample workspace.</strong> Fictional people and records, kept only in this browser.</span>
    <span className="sample-bar-links"><Link href="/">Back to website</Link><Link href="/account/sign-in">Sign in for real</Link></span>
  </p>;
}
