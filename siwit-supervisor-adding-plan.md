# SIWIT supervisor-adding plan: beating the SIWES portal by doing the work for students

Written 15 October 2026. This is a proposal for the founder and the Caritas coordinator to review. It builds on [the supervisor pilot plan](siwit-supervisor-pilot-plan.md), [the small-business supervision flow](siwit-small-business-supervision-flow.md) and [the account contract](siwit-account-access-contract.md). Their security rules still apply: independent verification, bound one-time codes, explicit accept-and-supervise grants and no signing without an authenticated supervisor. Where this plan suggests changing one of those documents, it says so.

## 1. The strategy in one paragraph

The SIWES portal is a filing system that nobody maintains. Students are left to find a placement, work out the steps, chase a supervisor for signatures and rebuild the logbook at the end. SIWIT wins by running a service, not just a website. SIWIT staff (you during the pilot, a small placement desk later) do the verifying, onboarding, chasing and paperwork. The student's job shrinks to doing the training and writing an honest daily entry. Software handles everything repeatable: reminders, status, prefill and export. People handle trust: verifying businesses, the first contact with each supervisor, disputes and escalations.

"Carrying the burden" only works if it stays affordable, so section 7 explains how to keep the human work small and how it is paid for.

## 2. Where the SIWES portal lets students down

From the [public portal review](siwes-public-portal-review.md) of 30 September 2026. Only public pages were inspected; authenticated dashboards may behave differently.

| What we saw on the portal | What it means for a student | What SIWIT does instead |
| --- | --- | --- |
| Guidance pages (About, SIWES, student, employer and institution "more" pages) are mostly empty | Students learn the process from rumour and seniors | A step-by-step SIWES-year checklist for their school with dates, kept current and showing when it was last checked |
| Employer directory rows lack branch and contact details | Students can't tell which employers are real or reachable | Only verified training sites are listed, each with a real address, a named supervisor and a "verified on" date |
| Employer intake list contains duplicates and test entries, with no sign of whether places are still open | Wasted applications and false hope | No public request board in the pilot. Businesses come through the school's existing contacts and students' own workplaces. Availability is shown only when a business confirms it, with a date |
| No visible place for a student to see their status | Students don't know whether anything is approved or missing | One placement timeline and a "what's missing" list |
| Logbook approval depends on employers profiling supervisors on a portal they rarely use | Unsigned weeks pile up until the end of the programme | A phone-first weekly review (target: 2 to 3 minutes per student-week), with SIWIT sending the reminders and following up |
| The contact page lists ITF area offices only | No one to ask when something goes wrong | A named support contact with a response-time target during the pilot |

What SIWIT must not do:

- Replace official ITF steps (SCAF, Form 8, the logbook's ITF section) or claim ITF affiliation. SIWIT helps students complete those steps on time and leaves their content to the official process.
- Ask anyone for their SIWES portal password.
- Present the browser demo as an official record.

## 3. What "better" means, in numbers

"Better than the SIWES website" has to be measurable, or the school has no reason to switch. Measure these during the pilot and compare them with a baseline:

| Measure | Pilot target (proposed) |
| --- | --- |
| Days from a student's first day at the workplace to a confirmed supervisor link | Same day for verified businesses; within 3 working days for a business new to SIWIT |
| Share of submitted weeks reviewed and signed within 7 days | At least 90% |
| Median supervisor time per routine student-week | No more than 3 minutes |
| Share of students with a complete, signed logbook by the end date, with no end-of-programme rush | Agree a target with the coordinator once the baseline is known |
| Support response time during working hours | Same working day |
| Invited supervisors who activate within 7 days | At least 90% |

**Get the baseline now.** Without one, "better" is a claim and not a result. Before November, ask the Caritas coordinator what usually goes wrong, and survey 10 to 20 students from the most recent cohort (suggested questions are in section 10). Useful baseline questions: how many weeks were signed late or all at once, how often they had to chase their supervisor, whether anything was lost, and how long the logbook took to finish at the end.

## 4. Supervisor adding today

The prototype already demonstrates this journey with fictional browser-local data:

1. A business onboards: size, training type, site, and whether the director supervises personally. Platform admin verifies it once.
2. Either the director holds owner, supervisor and accept-and-supervise grants in one account, or the business invites one named supervisor by email.
3. The student chooses the verified site and named supervisor, agrees dates and workdays, and generates a one-time supervision code bound to those terms.
4. The supervisor signs in, enters the code in **Add supervisee**, sees a minimal preview, then accepts or declines.
5. Acceptance records employer acceptance, the dated assignment, code use and the notification together. The logbook is prefilled from verified facts.

The security design is sound. The weak points are about how people actually behave, and that is where SIWIT can carry the burden.

## 5. Where supervisor adding will break in real life

1. **New workplaces wait on verification.** In the first cohort almost every student's workplace will be new to SIWIT. A student can't generate a code until the business is verified and the supervisor is active, so verification speed decides the student's experience.
2. **The evidence bar excludes real small businesses.** The pilot currently requires a website and a controlled business email. Many genuine workshops, labs, pharmacies, ICT centres and studios in Enugu have neither. Under the current rule they get pushed to paper, which is the very thing SIWIT is trying to fix.
3. **Supervisors have little reason to sign up.** Each extra step loses some of them. They gain nothing from an account unless SIWIT makes the job quicker than the paper logbook.
4. **Email is a weak channel for many supervisors.** Some rarely check email, and OTP emails can land in spam. Phones and WhatsApp reach them more reliably.
5. **The supervisor is often not the director.** The director has to invite them, so a second busy person must act before the student can link.
6. **Supervisors change mid-placement.** People resign, get moved or go on leave. The student shouldn't lose weeks of signatures.
7. **Some workplaces refuse digital tools.** Paper must stay available without making SIWIT records second-class.

## 6. Proposed improvements, in priority order

### 6.1 Assisted onboarding: "Tell us your workplace, we'll handle it"

This is the core of carrying the burden.

- The student taps **My workplace isn't on SIWIT yet** and gives the business name, location and the contact person's name and phone number. That takes about a minute.
- The SIWIT placement desk contacts the business within one working day, explains SIWIT, and completes onboarding with them on the phone or in person. Verification evidence is collected in the same conversation. The business never faces a long form alone.
- During that call, the director either chooses to supervise personally or names the supervisor so the invitation goes out immediately.
- The student keeps writing dated drafts while this happens (already supported) and sees a status: *Request received → SIWIT contacted the workplace → Verifying → Ready to link*.
- Proposed target: ready to link within 3 working days of the student's request. Measure the actual time.

Build need: a new **workplace onboarding request** record in the supervision domain, plus a desk queue in the admin dashboard showing age, status and next action. This replaces the passive "Invite your workplace to SIWIT" link as the main path. The link stays for businesses that prefer to self-serve.

### 6.2 Evidence tiers, so legitimate businesses without a website can qualify

Provider update, 19 October 2026: use [Prembly Basic CAC lookup](siwit-prembly-kyb-backend-plan.md) for the backend registry check, with Advanced escalation when needed. It can supply Tier B registry evidence; independent contact/site/authority checks remain. Provider selection is recorded, while the broader evidence-tier policy remains a proposal and live access/charges must be confirmed. Include billable checks and manual review in pilot operating costs.

Keep the account contract's rule that no single item proves authority and everything is independently corroborated. Add other ways to meet it, and record which way was used:

| Tier | Evidence (all required within a tier) |
| --- | --- |
| A. Online | Website, controlled published business email and independent corroboration (the current rule) |
| B. Registry | Business name and address matching a CAC public-search record, a call to an independently found phone number, and photos or a short video of signage and the training site taken during the desk call |
| C. In person | A visit by SIWIT or by the school's industrial-liaison or visiting staff confirming the site and the representative. Schools already visit placements, so reuse those visits where the school agrees |

In every tier, confirm the named representative's identity and authority. Show the tier to the school in placement status. Re-verify each new SIWES session rather than trusting a verification forever.

This changes the pilot rule in [the supervisor pilot plan](siwit-supervisor-pilot-plan.md) and the Business row of [the account contract](siwit-account-access-contract.md). Update both once you and the coordinator agree.

### 6.3 Make day one the linking moment

The student and supervisor are usually together on the first day. Make that the default: the student shows the code (later a QR code) on their phone and the supervisor enters it on theirs. The current 24-hour code expiry fits this well.

Give the student a printable one-page **SIWIT supervisor quick start** to hand over. It should cover what the supervisor does (review a week in about 3 minutes, add a remark, sign), what they never have to do (create logbook entries, fill in forms for the student), and who to call for help.

### 6.4 Fewer sign-in hurdles for supervisors

- Pilot: keep email OTP. Have the desk confirm each supervisor's first sign-in by phone, and check spam folders with them if the code doesn't arrive.
- After the pilot: add phone-number OTP by SMS for supervisors. Add WhatsApp reminders only once that channel is chosen and properly configured, as the pilot plan already requires.
- Reduce repeat OTPs. Keep a longer session on the supervisor's own phone for reading, and require fresh authentication only when signing, if the session is older than an agreed limit. This is a security trade-off to settle before building.

### 6.5 Director invites the supervisor in one minute, and SIWIT follows up

The director enters the supervisor's name and email. If the invitation isn't accepted within 48 hours, the desk calls the supervisor. The student sees "Waiting for your supervisor to activate" instead of silence.

### 6.6 SIWIT does the chasing, not the student

Use the pilot plan's proposed cadence and add the human step:

| When | What happens |
| --- | --- |
| Weekly | Email digest to the supervisor with a secure link to pending reviews. The link opens sign-in; it never approves anything |
| 3 days after submission | Automatic reminder |
| 7 days after submission | The school can see the overdue week, and the desk phones the supervisor |
| 14 days | Escalate to the business owner (if different) and agree a plan with the school |

The student never has to beg for a signature. Escalation creates a follow-up task. It never auto-approves anything or penalises the student.

### 6.7 Supervisor changes without lost work

The student taps **My supervisor changed**. The desk confirms with the business. The business invites the replacement (or the director takes over), and the student generates a fresh code bound to the new supervisor. Signed weeks keep the original signer. Whether the previous supervisor can still review their own overdue weeks follows the school's rule. The new supervisor never certifies weeks they didn't supervise. This follows the existing handover rules.

### 6.8 Paper stays first-class

Keep the school-approved paper route. When a paper page is uploaded, label its provenance, the signer and how it was checked. The person uploading never becomes the signer. A paper placement still benefits from SIWIT's checklist, reminders and final export.

## 7. Carrying the burden: the operating model

### Who does what

| Work | Automated | Done by people (placement desk) |
| --- | --- | --- |
| Reminders, digests, status updates | Yes | Only the 7-day phone follow-up |
| Logbook prefill and export | Yes | Checking the school's format once per edition |
| Business verification | Evidence checklist and record-keeping | Calls, CAC checks, site photos, visits |
| First supervisor activation | Invitation and OTP | A confirmation call |
| Disputes, authority problems, fraud flags | Flagging | All decisions |
| Student questions | Help pages and FAQs | Same-day replies |

### Rough workload for the pilot

These are estimates to replace with measured numbers. For 10 to 20 students across 3 to 5 businesses, expect roughly:

- 1 to 2 hours per business to onboard and verify, including the call and evidence;
- 15 to 30 minutes per supervisor for first activation and the quick-start walkthrough;
- 2 to 3 hours per week across the pilot for follow-ups, questions and the weekly overdue check.

One person can run that. Log your time per task from day one, because those logs become the support and onboarding labour inputs in the pricing formula in [the business brief](SIWIT-project-business-brief.md).

### Keeping it sustainable

- **Partner with the school's SIWES or industrial-liaison unit.** They already know the placement businesses and visit students. Their visits can supply tier C evidence, and their introductions shorten onboarding calls.
- **Verify a business once and reuse it.** Each verified business and supervisor serves every later student and cohort, so the work per student falls each year.
- **Write runbooks before the pilot**: a verification checklist, an onboarding call script, an escalation script and dispute handling. That lets someone else run the desk when you're unavailable, and shows the school the process is real.
- **Charge for the service, not the software.** Students and supervisors stay free for core use. The institution licence pays for the desk, consistent with the existing billing model.
- **Plan a hiring trigger.** Once your logged desk time regularly passes what you can give it, add a part-time desk assistant before quality drops.

## 8. Risks and guardrails

- **Verification mistakes become SIWIT's responsibility.** Record the evidence, tier and decision-maker for every approval. Re-verify each session, and keep the suspension and restore path in the admin tools.
- **Personal data.** Students' names, matriculation numbers, photos and signatures are personal data under the Nigeria Data Protection Act 2023. Before using live records, get advice on SIWIT's obligations and agree a data-processing arrangement with the school.
- **Affiliation claims.** Never imply ITF endorsement. Describe SIWIT as the school's tool for its SIWES logbook and supervision.
- **Rubber-stamping.** Software can't stop a supervisor from signing without reading. Show exactly what they're signing, keep signing per week and per student, and never offer bulk signing of unseen weeks.
- **Depending on one person.** Runbooks, a second admin account and backup restoration tests reduce the risk that everything stops if you're unavailable.
- **Overpromising.** Until the backend exists, present the prototype as a demonstration and present pilot results as measured, with their gaps.

## 9. Build order

Dates follow the pilot plan's proposed sequencing and depend on the school's calendar.

**Phase 0, now to mid-November 2026: decisions and evidence**
- Agree the decisions in section 11.
- Collect the baseline (section 10) and secure a named Caritas sponsor.
- Run the 5-supervisor usability test with fictional data. Time the Add supervisee and weekly review steps.
- Write the desk runbooks. If tiers are approved, update the evidence rules in the account contract and pilot plan.

**Phase 1, mid-November 2026 to January 2027: the real backend**
- Persistent identity and OTP sign-in; businesses, sites and verification decisions with an evidence tier field.
- Workplace onboarding requests and the desk queue in `/admin`.
- Server-side supervision codes with transactional Add supervisee, dated assignments, weekly review and versioned sign-offs.
- Notification outbox with email delivery, the reminder cadence, and an overdue-review list for the desk.
- Private export of the school-format logbook.

Where this lands in the existing code:

| Area | Current home |
| --- | --- |
| Codes, Add supervisee, placements | [lib/supervision.ts](siwes-platform/lib/supervision.ts) |
| Verification decisions, grants, evidence tier | [lib/account-contract.ts](siwes-platform/lib/account-contract.ts) |
| Business onboarding and supervisor invitations | [components/business-dashboard.tsx](siwes-platform/components/business-dashboard.tsx) |
| Desk queue and verification | [app/admin/page.tsx](siwes-platform/app/admin/page.tsx) |
| Supervisor home and student timeline | [app/dashboard.tsx](siwes-platform/app/dashboard.tsx) |

**Phase 2, before the 2027 cohort: the four-week parallel pilot**
- 10 to 20 students and 3 to 5 businesses, including at least one business verified through tier B or C, a director who supervises personally, an invited supervisor, and a rehearsed supervisor handover.
- Measure everything in section 3 against the baseline.

**Phase 3, after the pilot**
- Phone OTP, WhatsApp reminders (once configured), QR codes, offline drafts, the SIWES-year checklist for more schools, and verification reuse across schools.

## 10. Next 14 days

1. Request a meeting with the Caritas SIWES coordinator. Bring a fictional printed logbook and this plan's section 3 targets.
2. Send the baseline survey to recent-cohort students. Suggested questions:
   - How did you find your placement, and how long did it take?
   - How many weeks were signed late, or all at the end?
   - How many times did you have to remind your supervisor?
   - Did you lose any logbook pages or have to rewrite them?
   - How long did finishing the logbook take at the end?
   - What was the most frustrating part of SIWES?
3. List the businesses that already host Caritas students. Phone 3 to 5 of them and ask whether they would join a pilot and who would supervise.
4. Book 5 supervisors for the usability test.
5. Draft the verification checklist and the onboarding call script.

## 11. Decisions needed

| Decision | Recommendation |
| --- | --- |
| Accept evidence tiers B and C alongside the website and business-email route? | Yes. Otherwise many real small businesses are pushed to paper |
| Who runs the placement desk in the pilot? | You, with written runbooks and time logging from day one |
| Phone OTP for supervisors in the pilot, or later? | Later. Use email OTP plus a desk confirmation call for the pilot |
| What turnaround should SIWIT promise for new workplaces? | Aim for 3 working days, measure it, and publish the measured figure |
| Should the school's visiting staff provide tier C evidence? | Ask the coordinator. It saves travel and builds school ownership |
