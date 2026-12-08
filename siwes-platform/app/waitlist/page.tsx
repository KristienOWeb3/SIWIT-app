import type { Metadata } from "next";
import Link from "next/link";
import "../site.css";
import "./waitlist.css";
import WaitlistForm from "./waitlist-form";

export const metadata: Metadata = {
  title: "Join the SIWES pilot waitlist | SIWIT app",
  description: "Nigerian universities and workplace partners can register their interest in the SIWIT pilot.",
};

export default function WaitlistPage() {
  return <div className="site-page">
    <header className="site-header"><Link className="site-brand" href="/"><span className="site-mark">S</span><span>SIWIT app</span></Link><nav className="site-nav" aria-label="Main navigation"><Link href="/">Home</Link><Link href="/about">About us</Link><Link href="/services">Services</Link><Link href="/products">Products</Link></nav><Link className="site-header-action" href="/sign-in">Open demo</Link></header>
    <main>
      <section className="site-subhero"><span className="site-overline">Waitlist</span><h1>Join the SIWIT university pilot.</h1><p>Share your university or workplace details. The SIWIT team will contact you about pilot eligibility and onboarding.</p></section>
      <section className="site-content waitlist-layout">
        <WaitlistForm />
        <aside className="waitlist-aside" aria-label="What happens next">
          <h2>What happens next</h2>
          <ol>
            <li><strong>We contact you</strong><span>Someone from the placement desk calls or WhatsApps the number you give us.</span></li>
            <li><strong>We verify you</strong><span>We confirm the university or workplace is eligible before anyone can use it for SIWES.</span></li>
            <li><strong>We set you up</strong><span>We agree the pilot scope with university SIWES staff and onboard the participating workplaces.</span></li>
          </ol>
          <p>Workplaces can provide training-site details during onboarding.</p>
        </aside>
      </section>
    </main>
    <footer className="site-footer"><Link className="site-brand" href="/"><span className="site-mark">S</span><span>SIWIT app</span></Link><span>Industrial training, organised.</span><nav aria-label="Footer navigation"><Link href="/about">About</Link><Link href="/services">Services</Link><Link href="/products">Products</Link><Link href="/itf">ITF preview</Link><Link href="/admin">Admin preview</Link></nav></footer>
  </div>;
}
