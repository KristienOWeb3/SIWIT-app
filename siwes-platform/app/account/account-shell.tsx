import Link from "next/link";
import "../site.css";
import "./account.css";

/** Public site header and footer around the real (non-demo) account pages. */
export default function AccountShell({ children }: { children: React.ReactNode }) {
  return <div className="site-page">
    <header className="site-header">
      <Link className="site-brand" href="/" aria-label="SIWIT app home">
        <span className="site-mark" aria-hidden="true">S</span><span>SIWIT app</span>
      </Link>
      <nav className="site-nav" aria-label="Main navigation">
        <Link href="/">Home</Link>
        <Link href="/about">About</Link>
      </nav>
      <Link className="site-header-action" href="/waitlist">Join the pilot</Link>
    </header>
    <main className="account-main">{children}</main>
    <footer className="site-footer">
      <Link className="site-brand" href="/"><span className="site-mark">S</span><span>SIWIT app</span></Link>
      <span>Industrial training, organised.</span>
    </footer>
  </div>;
}
