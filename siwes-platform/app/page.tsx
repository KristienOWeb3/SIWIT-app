import Link from "next/link";
import "./site.css";

const trainingSteps = [
  ["School adds eligible students", "Students verify the email on their school roster and confirm their particulars."],
  ["Student agrees a placement", "After agreeing the dates and site with the workplace, the student shares a one-time supervision code."],
  ["Named supervisor accepts", "An invited supervisor previews the agreed terms and accepts the student for that training period."],
  ["Daily entries, weekly sign-off", "Students record each day. Supervisors review attendance and work, then sign or return the week."],
  ["Logbook ready for submission", "The university follows each student’s progress. Completed records can be printed in the school’s format."],
];

const sampleWorkspaces = [
  { label: "Student", description: "Record a day and see what your week still needs.", route: "/student" },
  { label: "Workplace supervisor", description: "Add a supervisee and review their work.", route: "/workplace" },
  { label: "University office", description: "Follow student progress and check readiness.", route: "/institution" },
  { label: "Business owner", description: "Manage a training site and invite named supervisors.", route: "/business" },
];

export default function Home() {
  return (
    <div className="site-page siwit-landing">
      <header className="site-header">
        <Link className="site-brand" href="/" aria-label="SIWIT app home">
          <span className="site-mark" aria-hidden="true">S</span><span>SIWIT app</span>
        </Link>
        <nav className="site-nav" aria-label="Main navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#universities">For universities</a>
          <a href="#workplaces">For workplaces</a>
          <Link href="/about">About</Link>
        </nav>
        <div className="landing-header-actions">
          <Link className="site-header-action" href="/sign-in">Sign in</Link>
          <Link className="site-button site-button-dark" href="/waitlist">Join the pilot</Link>
        </div>
      </header>

      <main>
        <section className="site-hero">
          <div className="site-hero-copy">
            <span className="site-overline">SIWES for Nigerian universities</span>
            <h1>Follow industrial training, week by week.</h1>
            <p>See where your students are placed, what they recorded, who signed each week and what’s still needed for submission.</p>
            <div className="site-actions">
              <Link className="site-button site-button-dark" href="/waitlist">Join the pilot waitlist</Link>
              <a className="site-button site-button-light" href="#sample-workspaces">Try the sample workspaces</a>
            </div>
            <span className="site-hero-note">SIWIT operates independently of the Industrial Training Fund.</span>
          </div>

          <div className="site-content-grid landing-preview">
            <article aria-labelledby="landing-preview-heading">
              <div className="landing-preview-header">
                <div>
                  <span className="site-overline">University office</span>
                  <h2 id="landing-preview-heading">Training progress</h2>
                </div>
                <span className="badge">Sample data</span>
              </div>
              <dl className="landing-preview-metrics">
                <div><dt>Placed and active</dt><dd>48</dd></div>
                <div><dt>Not yet placed</dt><dd>6</dd></div>
                <div><dt>Weeks awaiting sign-off</dt><dd>9</dd></div>
              </dl>
              <ul className="landing-preview-students">
                <li><span>Chiamaka Obi</span><span>Week 9 awaiting sign-off</span></li>
                <li><span>Tunde Adeyemi</span><span>Up to date</span></li>
                <li><span>Halima Bello</span><span>No placement yet</span></li>
              </ul>
            </article>
          </div>
        </section>

        <section className="site-section landing-workflow" id="how-it-works">
          <div className="site-section-head">
            <span className="site-overline">How it works</span>
            <h2>One training record, from placement to submission.</h2>
          </div>
          <ol className="site-steps">
            {trainingSteps.map(([title, description], index) => (
              <li key={title}>
                <article>
                  <span aria-hidden="true">{index + 1}</span>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </article>
              </li>
            ))}
          </ol>
          <div className="site-content-grid landing-audiences">
            <article id="universities">
              <span className="site-overline">For universities</span>
              <h2>See who is placed, who is behind and who is ready.</h2>
              <ul>
                <li>Add students to the eligible roster.</li>
                <li>Follow placements and weekly sign-offs.</li>
                <li>Open each completed logbook from the student’s record.</li>
              </ul>
              <Link className="site-text-link" href="/waitlist">Join the university pilot</Link>
            </article>
            <article id="workplaces">
              <span className="site-overline">For training workplaces</span>
              <h2>Connect students and review their training.</h2>
              <ul>
                <li>Register the business and the site where students train.</li>
                <li>Invite each supervisor to their own account.</li>
                <li>Review attendance and work, then sign or return the week.</li>
              </ul>
              <Link className="site-text-link" href="/sign-up">Register a training workplace</Link>
            </article>
          </div>
        </section>

        <div className="site-section landing-pilot">
          <section className="site-closer" aria-labelledby="landing-pilot-heading">
            <div>
              <span className="site-overline">University pilot</span>
              <h2 id="landing-pilot-heading">Start with one department and the workplaces it uses.</h2>
              <p>Tell us about your school. The placement desk will follow up about eligibility and getting set up.</p>
            </div>
            <div className="site-note">
              <strong>What happens next</strong>
              <p>Register your interest first. You’ll set up an account separately.</p>
              <Link className="site-button site-button-dark" href="/waitlist">Join the pilot waitlist</Link>
              <p>Already invited? <Link className="site-text-link" href="/sign-in">Sign in</Link></p>
            </div>
          </section>
        </div>

        <section className="site-section site-audience" id="sample-workspaces">
          <div className="site-section-head">
            <span className="site-overline">Sample workspaces</span>
            <h2>Look around before you sign up.</h2>
            <p>The demo uses fictional people and records.</p>
          </div>
          <div className="site-audience-grid">
            {sampleWorkspaces.map((workspace) => (
              <article key={workspace.route}>
                <h3><Link href={workspace.route}>{workspace.label}</Link></h3>
                <p>{workspace.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="site-section site-future landing-access">
          <div>
            <span className="site-overline">Common questions</span>
            <h2>Getting access</h2>
          </div>
          <dl>
            <dt><strong>I’m a student. How do I get in?</strong></dt>
            <dd>Sign in with the email your school has added to its SIWES roster. Contact your school office if it can’t find your record.</dd>
            <dt><strong>I supervise students at work.</strong></dt>
            <dd>Your employer invites you by email to a named training site. Use that email to sign in.</dd>
            <dt><strong>Who decides what counts as an official submission?</strong></dt>
            <dd>Each university sets its own submission requirements.</dd>
          </dl>
        </section>
      </main>

      <footer className="site-footer">
        <div className="landing-footer-copy">
          <Link className="site-brand" href="/">SIWIT app</Link>
          <span>Industrial training, organised.</span>
        </div>
        <nav aria-label="Footer navigation">
          <Link href="/about">About</Link>
          <Link href="/services">Services</Link>
          <Link href="/products">Products</Link>
          <Link href="/waitlist">Waitlist</Link>
          <Link href="/brand">Brand kit</Link>
          <Link href="/itf">ITF preview</Link>
          <Link href="/admin">Admin preview</Link>
          <Link href="/sign-in">Sign in</Link>
        </nav>
      </footer>
    </div>
  );
}
