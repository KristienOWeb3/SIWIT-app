import Link from "next/link";
import "../site.css";

export default function AdminPage() {
  return <div className="site-page">
    <header className="site-header"><Link className="site-brand" href="/"><span className="site-mark">S</span><span>SIWIT app</span></Link><nav className="site-nav" aria-label="Main navigation"><Link href="/">Home</Link><Link href="/about">About us</Link><Link href="/services">Services</Link><Link href="/products">Products</Link></nav><Link className="site-header-action" href="/sign-in">Open demo</Link></header>
    <main><section className="site-subhero"><span className="site-overline">Future destination / Admin</span><h1>Administration preview.</h1><p>This route shows where platform administration may live later. It is not an active admin console and does not grant access to student or institution records.</p><div className="site-subnav"><Link href="/">Return home</Link><Link href="/sign-in">Open role demo</Link></div></section></main>
    <footer className="site-footer"><Link className="site-brand" href="/"><span className="site-mark">S</span><span>SIWIT app</span></Link><span>Industrial training, organised.</span><nav aria-label="Footer navigation"><Link href="/about">About</Link><Link href="/services">Services</Link><Link href="/products">Products</Link></nav></footer>
  </div>;
}
