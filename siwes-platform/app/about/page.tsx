import type { Metadata } from "next";
import Link from "next/link";
import SiteFooter from "@/components/site-footer";
import "../site.css";

export const metadata: Metadata = {
  title: "About us | SIWIT app",
  description: "About SIWIT, one record of SIWES industrial training for students, workplaces and universities.",
};

export default function AboutPage() {
  return <div className="site-page">
    <header className="site-header"><Link className="site-brand" href="/"><span className="site-mark">S</span><span>SIWIT app</span></Link><nav className="site-nav" aria-label="Main navigation"><Link href="/">Home</Link><Link className="current" href="/about">About us</Link><Link href="/services">Services</Link><Link href="/products">Products</Link></nav><Link className="site-header-action" href="/account/sign-in">Sign in</Link></header>
    <main><section className="site-subhero"><span className="site-overline">About us</span><h1>Built around the work students actually do.</h1><p>Industrial training involves more than a final signature. Students need a way to record each day, supervisors need a way to review several students, and Nigerian universities need to know who is on track to submit.</p></section>
      <section className="site-content"><div className="site-simple-list"><div><span>01</span><div><h2>Schools add their students</h2><p>The university SIWES office adds each eligible student for the year. Students sign in with the email on that list and confirm their details.</p></div></div><div><span>02</span><div><h2>Students connect a supervisor</h2><p>After agreeing a placement with a workplace, the student shares a one-time supervision code. The named supervisor checks the dates and site, then accepts.</p></div></div><div><span>03</span><div><h2>Every day counts</h2><p>The daily entry records attendance and work in one place. Supervisors review each week and sign it, or return it with a note.</p></div></div><div><span>04</span><div><h2>Universities follow progress</h2><p>SIWES staff see who is placed, who is behind and who is ready. Completed logbooks print in the school’s own format.</p></div></div></div><div className="site-subnav"><Link href="/services">See the services</Link><Link href="/#sample-workspaces">Try the sample workspaces</Link></div></section></main>
    <SiteFooter />
  </div>;
}
