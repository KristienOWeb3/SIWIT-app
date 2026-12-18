import Link from "next/link";

/** One footer for the public pages and account pages, so every page offers the same ways around. */
export default function SiteFooter() {
  return <footer className="site-footer">
    <Link className="site-brand" href="/"><span className="site-mark" aria-hidden="true">S</span><span>SIWIT app</span></Link>
    <span>Industrial training, organised.</span>
    <nav aria-label="Footer navigation">
      <Link href="/">Home</Link>
      <Link href="/about">About</Link>
      <Link href="/services">Services</Link>
      <Link href="/products">Products</Link>
      <Link href="/waitlist">Join the pilot</Link>
      <Link href="/account/sign-in">Sign in</Link>
    </nav>
  </footer>;
}
