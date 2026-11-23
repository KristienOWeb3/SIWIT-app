import type { Metadata } from "next";
import Link from "next/link";
import "../site.css";
import "./waitlist.css";
import WaitlistForm from "./waitlist-form";

export const metadata: Metadata = {
  title: "Join the waitlist | SIWIT app",
  description: "Schools and businesses can join the SIWIT app waitlist. Our placement desk will contact you to set up your account.",
};

export default function WaitlistPage() {
  return <div className="site-page">
    <header className="site-header"><Link className="site-brand" href="/"><span className="site-mark">S</span><span>SIWIT app</span></Link><nav className="site-nav" aria-label="Main navigation"><Link href="/">Home</Link><Link href="/about">About us</Link><Link href="/services">Services</Link><Link href="/products">Products</Link></nav><Link className="site-header-action" href="/sign-in">Open demo</Link></header>
    <main>
      <section className="site-subhero"><span className="site-overline">Waitlist</span><h1>Bring your school or business to SIWIT.</h1><p>Tell us who you are and how to reach you. It takes about two minutes. Our placement desk will call or WhatsApp you, check your details, and set up your account with you, including your branches and addresses.</p></section>
      <section className="site-content waitlist-layout">
        <WaitlistForm />
        <aside className="waitlist-aside" aria-label="What happens next">
          <h2>What happens next</h2>
          <ol>
            <li><strong>We contact you</strong><span>Someone from the placement desk calls or WhatsApps the number you give us.</span></li>
            <li><strong>We verify you</strong><span>We confirm the school or business is real before anyone can use it for SIWES.</span></li>
            <li><strong>We set you up</strong><span>Together we add your branches, addresses, supervisors or SIWES coordinator.</span></li>
          </ol>
          <p>You don't need your CAC certificate or a list of branches yet. We'll ask for those when we set you up.</p>
        </aside>
      </section>
    </main>
    <footer className="site-footer"><Link className="site-brand" href="/"><span className="site-mark">S</span><span>SIWIT app</span></Link><span>Industrial training, organised.</span><nav aria-label="Footer navigation"><Link href="/about">About</Link><Link href="/services">Services</Link><Link href="/products">Products</Link><Link href="/itf">ITF preview</Link><Link href="/admin">Admin preview</Link></nav></footer>
  </div>;
}
