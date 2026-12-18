import type { Metadata } from "next";
import Link from "next/link";
import SiteFooter from "@/components/site-footer";
import "../site.css";

export const metadata: Metadata = {
  title: "Services | SIWIT app",
  description: "What SIWIT does for university SIWES offices, training workplaces and students.",
};

export default function ServicesPage() {
  return <div className="site-page">
    <header className="site-header"><Link className="site-brand" href="/"><span className="site-mark">S</span><span>SIWIT app</span></Link><nav className="site-nav" aria-label="Main navigation"><Link href="/">Home</Link><Link href="/about">About us</Link><Link className="current" href="/services">Services</Link><Link href="/products">Products</Link></nav><Link className="site-header-action" href="/account/sign-in">Sign in</Link></header>
    <main><section className="site-subhero"><span className="site-overline">Services</span><h1>The steps of industrial training, kept together.</h1><p>SIWIT covers the student roster, connecting each student to a named workplace supervisor, daily records, weekly sign-off and the final logbook.</p></section>
      <section className="site-content"><div className="site-content-grid"><article><span className="site-card-index">FOR UNIVERSITIES</span><h2>Student eligibility</h2><p>University staff list the students doing industrial training that year, with email, registration number, and department.</p></article><article><span className="site-card-index">FOR STUDENTS</span><h2>Supervisor connection</h2><p>Once a placement is agreed, the student shares a one-time code and the named supervisor accepts them for that training period.</p></article><article><span className="site-card-index">FOR WORKPLACES</span><h2>Workplace account</h2><p>A business registers its training sites and invites its supervisors. Each supervisor follows their own students and signs their weeks.</p></article><article><span className="site-card-index">EVERY WORKDAY</span><h2>Daily record</h2><p>Attendance and logbook entries belong to the same daily record, so students do not enter the same day twice.</p></article><article><span className="site-card-index">AT THE END</span><h2>Printable logbook</h2><p>Preview a sample university logbook. Each university can use the standard SIWIT format or its own published template.</p></article><article><span className="site-card-index">FOR EVERYONE</span><h2>Clear status</h2><p>Each role sees the information needed for its part of the training process.</p></article></div><div className="site-subnav"><Link href="/products">See the products</Link><Link href="/#sample-workspaces">Try the sample workspaces</Link></div></section></main>
    <SiteFooter />
  </div>;
}
