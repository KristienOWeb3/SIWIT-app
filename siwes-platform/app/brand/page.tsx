import type { Metadata } from "next";
import Link from "next/link";
import styles from "./brand.module.css";

export const metadata: Metadata = {
  title: "SIWIT brand kit | Industrial training, connected",
  description: "The SIWIT identity: logos, colour palette, typography and practical guidelines. Download the complete brand kit.",
};

const colours = [
  { name: "Forest", hex: "#123D32", role: "Our signature", light: true },
  { name: "Pine", hex: "#21614D", role: "Depth & emphasis", light: true },
  { name: "Paper", hex: "#F7F6EF", role: "Room to breathe", light: false },
  { name: "Lime", hex: "#D8EF89", role: "A little momentum", light: false },
  { name: "Ink", hex: "#182B24", role: "Clarity first", light: true },
  { name: "Muted", hex: "#596B62", role: "Supporting details", light: true },
];

function Arrow({ down = false }: { down?: boolean }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d={down ? "M12 4v15m-6-6 6 6 6-6M5 22h14" : "M5 12h14m-6-6 6 6-6 6"} /></svg>;
}

export default function BrandPage() {
  return (
    <div className={styles.page}>
      <a className={styles.skip} href="#brand-main">Skip to brand kit</a>
      <header className={styles.header}>
        <Link href="/" aria-label="SIWIT home"><img src="/brand/logo-primary.svg" width="132" height="36" alt="SIWIT" /></Link>
        <nav aria-label="Brand navigation"><Link href="/">Back to SIWIT <Arrow /></Link><a href="/brand/siwit-brand-kit.zip" download className={styles.smallButton}>Download kit <Arrow down /></a></nav>
      </header>

      <main id="brand-main">
        <section className={styles.hero} aria-labelledby="brand-title">
          <div className={styles.heroCopy}><span className={styles.eyebrow}>THE SIWIT IDENTITY / V1.0</span><h1 id="brand-title">Built to<br />bring us<br /><span>together.</span></h1><p>A shared identity for a more connected industrial training experience. Clear, confident, and full of possibility.</p><a href="/brand/siwit-brand-kit.zip" download className={styles.primaryButton}>Get the complete brand kit <Arrow down /></a><small>SVG logos · Colour tokens · Fonts · Brand guide</small></div>
          <div className={styles.heroArt}><div className={styles.artTop}><span>ONE PATH. SHARED PROGRESS.</span><span>01—26</span></div><div className={styles.logoField}><img src="/brand/mark-reversed.svg" alt="SIWIT connected-path brand mark" width="240" height="240" /></div><div className={styles.artBottom}><span>Industrial training,<br />connected.</span><span className={styles.artDot} aria-hidden="true" /></div></div>
        </section>

        <section className={styles.section} aria-labelledby="logo-title">
          <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>01 / THE LOGO</span><h2 id="logo-title">A path with purpose.</h2></div><p>An open S connects the steps of a training journey. A single point looks ahead. Simple enough for a small screen, distinctive enough to stand on its own.</p></div>
          <div className={styles.logoGrid}>
            <article className={styles.logoCard}><div className={styles.primaryPreview}><img src="/brand/logo-primary.svg" alt="Primary SIWIT logo in forest green" width="288" height="78" /></div><div className={styles.assetFooter}><div><h3>Primary logo</h3><span>For light backgrounds</span></div><a href="/brand/logo-primary.svg" download aria-label="Download primary logo SVG"><Arrow down /></a></div></article>
            <article className={styles.logoCard}><div className={styles.reversePreview}><img src="/brand/logo-reversed.svg" alt="Reversed SIWIT logo in warm white" width="288" height="78" /></div><div className={styles.assetFooter}><div><h3>Reversed logo</h3><span>For dark backgrounds</span></div><a href="/brand/logo-reversed.svg" download aria-label="Download reversed logo SVG"><Arrow down /></a></div></article>
            <article className={styles.logoCard}><div className={styles.monoPreview}><img src="/brand/logo-mono.svg" alt="Monochrome SIWIT logo" width="288" height="78" /></div><div className={styles.assetFooter}><div><h3>Monochrome logo</h3><span>For single-colour applications</span></div><a href="/brand/logo-mono.svg" download aria-label="Download monochrome logo SVG"><Arrow down /></a></div></article>
          </div>
          <div className={styles.logoNote}><p><strong>Let it breathe.</strong> Leave clear space equal to a quarter of the mark’s height. Minimum sizes: 112 px for the full logo, 24 px for the mark.</p><a href="/brand/mark.svg" download>Download the standalone mark <Arrow down /></a></div>
        </section>

        <section className={styles.section} aria-labelledby="colour-title">
          <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>02 / COLOUR</span><h2 id="colour-title">Grounded. With a spark.</h2></div><p>Deep greens bring confidence. Warm paper gives ideas space. A touch of lime keeps things moving forward.</p></div>
          <div className={styles.swatchGrid}>{colours.map(colour => <article key={colour.name} className={styles.swatch} style={{ backgroundColor: colour.hex, color: colour.light ? "#F7F6EF" : "#182B24" }}><span>{colour.role}</span><div><h3>{colour.name}</h3><code>{colour.hex}</code></div></article>)}</div>
          <div className={styles.logoNote}><p><strong>Make every word readable.</strong> Use paper on forest, ink on paper, and forest on lime. Keep lime out of body text on light backgrounds.</p><a href="/brand/tokens.css" download>Download colour tokens <Arrow down /></a></div>
        </section>

        <section className={styles.typeSection} aria-labelledby="type-title">
          <div className={styles.typeIntro}><span className={styles.eyebrow}>03 / TYPOGRAPHY</span><h2 id="type-title">A confident voice.<br />A human character.</h2><p>Kedebideri gives SIWIT its distinctive rhythm. Bold enough to lead, clear enough for the everyday details.</p><a href="/brand/siwit-brand-kit.zip" download className={styles.textLink}>Get the fonts & licence <Arrow down /></a><div className={styles.typeWeights}><span>Regular 400</span><span>SemiBold 600</span><span>Bold 700</span></div></div><div className={styles.typeSample}><span className={styles.bigType}>Aa</span><p>Make your<br />experience count.</p><div>ABCDEFGHIJKLMNOPQRSTUVWXYZ<br />abcdefghijklmnopqrstuvwxyz<br />0123456789 &amp; @ ! ?</div></div>
        </section>

        <section className={styles.section} aria-labelledby="voice-title">
          <div className={styles.sectionHeading}><div><span className={styles.eyebrow}>04 / OUR VOICE</span><h2 id="voice-title">Helpful. Always human.</h2></div><p>Speak plainly. Make the next step clear. Respect the effort behind every training day.</p></div>
          <div className={styles.voiceGrid}><article><span>BE CLEAR</span><h3>“Your week is ready<br />for review.”</h3><p>Say what happened and what comes next. Skip the jargon.</p></article><article><span>BE ENCOURAGING</span><h3>“Save your entry.<br />Continue later.”</h3><p>Help people make progress at a pace that works for them.</p></article><article><span>BE HONEST</span><h3>“Listed. Awaiting<br />verification.”</h3><p>Be precise about approval, availability and platform status.</p></article></div>
        </section>

        <section className={styles.downloadSection} aria-labelledby="download-title"><div><span className={styles.eyebrow}>MAKE IT YOUR NEXT STARTING POINT</span><h2 id="download-title">Everything you need.<br />One considered kit.</h2><p>Six logo assets, a social artwork template, colour tokens, three font weights and a practical guide to using them.</p></div><div className={styles.downloadActions}><a href="/brand/siwit-brand-kit.zip" download className={styles.limeButton}>Download brand kit <Arrow down /></a><a href="/brand/brand-guide.md" download>Download the brand guide <Arrow /></a><a href="/brand/social-card.svg" download>Download social artwork <Arrow /></a><a href="/brand/tokens.json" download>Download JSON tokens <Arrow /></a></div></section>
      </main>
      <footer className={styles.footer}><Link href="/" aria-label="SIWIT home"><img src="/brand/logo-primary.svg" alt="SIWIT" width="110" height="30" /></Link><span>Industrial training, connected.</span><span>Brand kit v1.0 · 2026</span></footer>
    </div>
  );
}
