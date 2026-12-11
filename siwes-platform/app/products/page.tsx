import Link from "next/link";
import "../site.css";

export default function ProductsPage() {
  return <div className="site-page">
    <header className="site-header"><Link className="site-brand" href="/"><span className="site-mark">S</span><span>SIWIT app</span></Link><nav className="site-nav" aria-label="Main navigation"><Link href="/">Home</Link><Link href="/about">About us</Link><Link href="/services">Services</Link><Link className="current" href="/products">Products</Link></nav><Link className="site-header-action" href="/sign-in">Sign in</Link></header>
    <main><section className="site-subhero"><span className="site-overline">Products</span><h1>One training record. Different views.</h1><p>University SIWES staff, students and workplace supervisors each see the part of the training record they need. Try each one with sample data.</p></section>
      <section className="site-content"><div className="site-content-grid"><article><span className="site-card-index">STUDENT</span><h2>Student dashboard</h2><p>Record each day, add weekly work photos, and see what your week still needs.</p><Link className="site-text-link" href="/student">Open student view</Link></article><article><span className="site-card-index">WORKPLACE</span><h2>Workplace dashboard</h2><p>Add a supervisee with their code, review their work and sign each week.</p><Link className="site-text-link" href="/workplace">Open workplace view</Link></article><article><span className="site-card-index">UNIVERSITY</span><h2>University dashboard</h2><p>Add student information and follow training records and reports.</p><Link className="site-text-link" href="/institution">Open university view</Link></article></div><p className="site-note">These views use fictional people and records.</p></section></main>
    <footer className="site-footer"><Link className="site-brand" href="/"><span className="site-mark">S</span><span>SIWIT app</span></Link><span>Industrial training, organised.</span><nav aria-label="Footer navigation"><Link href="/">Home</Link><Link href="/about">About</Link><Link href="/services">Services</Link></nav></footer>
  </div>;
}
