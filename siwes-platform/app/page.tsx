import Link from "next/link";
import "./site.css";

export default function Home() {
  return <div className="site-page">
    <header className="site-header">
      <Link className="site-brand" href="/" aria-label="SIWIT app home"><span className="site-mark">S</span><span>SIWIT app</span></Link>
      <nav className="site-nav" aria-label="Main navigation"><Link className="current" href="/">Home</Link><Link href="/about">About us</Link><Link href="/services">Services</Link><Link href="/products">Products</Link></nav>
      <Link className="site-header-action" href="/sign-in">Open demo</Link>
    </header>
    <main>
      <section className="site-hero">
        <div className="site-hero-copy"><span className="site-overline">Industrial training, in one place</span><h1>Keep the work.<br />Keep the record.</h1><p>SIWIT app gives students, workplace supervisors, and institutions a clear place to manage industrial training. Explore the current demo and see how each side works.</p><div className="site-actions"><Link className="site-button site-button-dark" href="/sign-in">Open the demo</Link><Link className="site-text-link" href="/waitlist">Join the waitlist</Link><Link className="site-text-link" href="/services">How it works</Link></div><span className="site-hero-note">Prototype preview. Sign-in and records are simulated for presentation.</span></div>
        <div className="site-hero-image" role="img" aria-label="Student and workplace supervisor reviewing work on a laptop" />
      </section>
      <section className="site-section site-intro"><div><span className="site-overline">The training record</span><h2>From the first workday to the final report.</h2></div><p>A student can find a training centre related to their course, record daily work, and share progress with a supervisor. The institution keeps a view of its students and their submitted work.</p></section>
      <section className="site-steps" aria-label="How SIWIT app works"><article><span>01</span><h3>School adds students</h3><p>The institution enters each student’s email, registration number, and department for the training year.</p></article><article><span>02</span><h3>Connect with a supervisor</h3><p>Students agree a place with the workplace and share a one-time consent code with its authorised supervisor.</p></article><article><span>03</span><h3>Work is recorded daily</h3><p>The supervisor accepts the code and adds the student as a supervisee. Students record their work during the agreed training period.</p></article></section>
      <section className="site-section site-audience"><div className="site-section-head"><span className="site-overline">Explore the demo</span><h2>A separate space for each role.</h2></div><div className="site-audience-grid"><article><span className="site-card-index">01 / STUDENT</span><h3>Student dashboard</h3><p>Choose a desired training centre, write daily entries, and prepare your report.</p><Link href="/student">View student demo</Link></article><article><span className="site-card-index">02 / WORKPLACE</span><h3>Workplace dashboard</h3><p>Add supervisees with their consent codes and supervise the students working at your organisation.</p><Link href="/workplace">View workplace demo</Link></article><article><span className="site-card-index">03 / INSTITUTION</span><h3>Institution dashboard</h3><p>Add eligible students and follow their training records.</p><Link href="/institution">View institution demo</Link></article></div></section>
      <section className="site-closer"><div><span className="site-overline">Ready to look around?</span><h2>Start with a role.</h2></div><div className="site-actions" style={{ marginTop: 0 }}><Link className="site-button site-button-light" href="/waitlist">Join the waitlist</Link><Link className="site-button site-button-light" href="/sign-in">Open demo sign-in</Link></div></section>
    </main>
    <footer className="site-footer"><Link className="site-brand" href="/"><span className="site-mark">S</span><span>SIWIT app</span></Link><span>Industrial training, organised.</span><nav aria-label="Footer navigation"><Link href="/waitlist">Waitlist</Link><Link href="/about">About</Link><Link href="/services">Services</Link><Link href="/products">Products</Link><Link href="/itf">ITF preview</Link><Link href="/admin">Admin preview</Link></nav></footer>
  </div>;
}
