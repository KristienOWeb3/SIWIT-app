# SIWIT app — product, operations and business brief

Prepared 29 September 2026. This brief describes the intended production product. The current repository is a browser-local presentation prototype: its people, institutions, workplaces, OTPs, billing and records are fictional. SIWIT is not an official ITF system and must not imply endorsement by ITF or Caritas University.

## 1. Executive summary

SIWIT is a multi-tenant platform for running the practical side of Nigerian SIWES/industrial training. It connects four parties:

1. A school authorises its students and staff.
2. A student chooses a course-related workplace and asks that workplace to accept them.
3. A named workplace supervisor confirms the training, reviews the student's work and attendance, and completes the supervisor portion of the logbook.
4. The school monitors progress, communicates with its students, and receives final records.

There is no school-controlled placement flow. The student chooses a desired training centre. The workplace accepts or declines based on relevance and capacity. The institution observes and administers its students but does not approve the student's choice.

The core business is institution-funded software. A school pays for 365 days of access and covers its students' core use. Additional revenue can come from onboarding, optional AI allowances, premium enterprise administration and custom integrations. Students should not need to pay to submit compulsory SIWES work.

The recommended production stack is Next.js on Vercel, Supabase for PostgreSQL/Auth/private file storage, Cloudflare for DNS/CDN/WAF and abuse protection, Resend for transactional email, OPay for institution payments, and Gemini for tightly scoped writing and document assistance.

## 2. Product boundaries

### What SIWIT does

- Verifies that students and staff were invited by an authorised institution or enterprise.
- Helps students find and record a course-related desired workplace.
- Lets workplaces accept or decline a training request and assign a named supervisor.
- Combines each day's work note and attendance claim into one daily logbook record.
- Supports supervisor review, weekly approval and institution oversight.
- Stores work photos, with at least one photo required for each worked week before completion.
- Produces an institution-specific printable logbook after completion.
- Can later prepare an institution summary PDF and a downloadable PowerPoint presentation.

### What SIWIT does not do

- It does not place a student at a workplace.
- It does not let a school approve or reject the student's workplace choice.
- It does not replace the workplace's decision about capacity or suitability.
- It does not let AI grade students, sign records or invent evidence.
- It does not make an uploaded image authentic merely because it passed an automated check.
- It does not represent ITF unless a formal integration or agreement exists.

## 3. Identity and access model

### Platform administrator

The SIWIT operator verifies institutions and enterprises, creates their first owner account, manages plans, handles support and can suspend a tenant for fraud or security reasons. Platform support must not casually browse student records; privileged access should be time-limited, logged and justified.

### Institution owner and staff

After a school accepts a proposal, the platform administrator verifies the school's authority, adds its name and logo, and sends a short-lived one-use magic link to the official institution mailbox. That creates the institution owner account.

The owner can invite staff and upload a student roster containing email, registration or matriculation number, course or department, session and any permitted profile data. Invited staff do not sign up again; they enter their personal invited email, receive an OTP and return to the institution dashboard. The owner can revoke staff access.

A one-year remembered browser session is convenient but risky for owner accounts. If retained, it should use rotating, revocable refresh tokens, trusted-device records and fresh authentication before sensitive actions. Institution owners should also have MFA.

### Enterprise owner, branches and workplace supervisors

The enterprise is bootstrapped through its official business mailbox in the same way. Its owner can create branches, assign managers and invite supervisors using their personal work email addresses. This solves the large-company problem: a UBA branch supervisor does not need access to a central UBA mailbox every time they sign in.

The main enterprise owner can revoke accounts and delegate branch administration. A named supervisor may manage several students. Routine return sign-in uses the supervisor's own invited email and OTP.

### Student

The school first adds the student's email to its authorised roster. A rostered student enters that email, receives an OTP, and completes any missing fields such as matriculation number, course and optional passport photograph. An unrecognised email cannot obtain student access and is directed to contact the school or begin an appropriate non-student registration flow.

For every returning user, one email-first sign-in screen resolves the account and sends an OTP. After successful verification, the app routes the person to Student, Workplace or Institution based on their account membership. People with more than one legitimate role should explicitly choose the active role after authentication.

## 4. End-to-end operating flow

### A. Institution setup

1. SIWIT verifies the institution and the authority of its official contact.
2. SIWIT sends a one-use magic link to the official school mailbox.
3. The institution owner configures branding, departments, staff and the current SIWES session.
4. The institution uploads or enters the eligible student roster.
5. The institution chooses SIWIT's standard logbook template or provides its own approved format.
6. Staff send notices such as resumption dates. Students see the institution as sender; the institution audit view records which staff member published each notice.

### B. Student registration and workplace selection

1. The student signs in with a rostered email and OTP.
2. The app loads school-provided details and asks for missing information.
3. The student searches a curated workplace directory or records a desired workplace related to their course.
4. The student visits or contacts the workplace and requests an available training slot.
5. The workplace accepts or declines. A decline returns the student to workplace search without creating a placement record.
6. After acceptance, the student selects the actual branch/location and a named supervisor confirms the training relationship.
7. If the student later changes workplace, the old association and records remain dated and read-only. Any school-specific permission rule is applied as policy, not as a placement approval step.

### C. Daily work and attendance

1. The student opens one daily logbook form.
2. The student enters the claimed arrival time and describes the work in their own words.
3. Skills or tools used are optional. The combined information can produce a clearer sentence such as, “I arrived at my workplace at 8:00 a.m. and worked with WordPress.”
4. The student may attach work photos. A photo is optional on an individual day, but at least one is required for each worked week before completion.
5. The app rejects the same file across different weeks by stored file hash, and also gives a clear filename-based warning. A renamed duplicate is still caught by its hash.
6. The named supervisor confirms or disputes attendance and reviews the entry. When quoting the student's entry, the review preserves the student's wording rather than rewriting it as the supervisor's statement.

### D. Weekly review and concerns

1. The supervisor reviews the week's entries and work photos.
2. The supervisor approves the week or returns it with a reason.
3. A concern report requires the selected student and displays that student's institution, which matters when one workplace hosts students from several Nigerian schools.
4. The institution sees progress, missing weeks, returned work and concerns. It does not become an approver of the workplace relationship.

### E. Completion, logbook, report and presentation

1. The student chooses “Finish IT” and confirms the action with a fresh OTP.
2. The system checks required weeks, weekly photos, supervisor responses and unresolved returned entries.
3. The supervisor completes structured questions for the printed record: supervisor identity, scheduled days, comments, rating and signature where authorised. The supervisor does not print the student's document.
4. SIWIT fills the institution's versioned logbook template with the student's entries and the supervisor's answers.
5. The student downloads or prints the final logbook for the institution's physical stamping process.
6. A separate institution PDF may contain a source-grounded summary and permitted images.
7. An optional `.pptx` presentation is generated after completion. It is downloaded and edited in PowerPoint or another compatible application; it is not edited inside SIWIT.

Each institution can use a different logbook format. Templates must be versioned so records already in progress continue using the version assigned to that training cycle.

## 5. Dashboards

### Student dashboard

- Overview and next required action.
- Find Workplace, which changes to My Training Centre after acceptance.
- Daily Logbook and Attendance as one workflow.
- Work Photos and weekly completeness.
- Report and Presentation on one page.
- School Notices.
- Profile, account and workplace-change request.

On mobile, the four most frequent destinations belong in the floating bottom navigation. The student's photograph opens Profile from the top left and the notification icon opens School Notices from the top right.

### Workplace dashboard

- Students assigned to the signed-in supervisor.
- Pending requests to accept or decline.
- Daily attendance and entry review.
- Weekly review.
- Logbook questions.
- Concerns, with student and institution context.
- Branch/team administration when the signed-in user has that permission.

The workplace is already the training centre, so it should not have a redundant Training Centre menu. There is no print action for supervisors.

### Institution dashboard

- Student roster and student information entry.
- Staff invitations, roles and revocation.
- Progress and completion monitoring.
- Notices and staff-level audit history.
- Logbook template management.
- Institution report access.
- Subscription, invoices and OPay payment state.

The institution header shows the school name and “Institution”; a signed-in operator is identified beneath it as “Staff” or the assigned institutional role.

### Platform administration

- Institution and enterprise verification.
- One-use onboarding link issuance.
- Tenant, plan and payment management.
- Security, abuse and audit review.
- Support tools with controlled impersonation or support access.
- Template publishing and version history.
- Operational metrics without exposing unnecessary student content.

## 6. Revenue model

### Primary revenue

The institution buys a 365-day SIWIT subscription through OPay. Core student and supervisor workflows are covered by that institution plan. Non-payment suspends institution staff access to student data and reports after a reasonable grace period, while students and already assigned supervisors retain enough access to continue and preserve training work.

The best commercial structure is:

`annual institution fee + active-student allowance/overage + first-year onboarding + optional modules`

This is better than charging every student individually because the school controls eligibility, needs the final records and is the organisational buyer.

### Additional revenue

- First-year onboarding and data-import fee.
- Custom logbook template setup when a school's format needs mapping and testing.
- Optional AI allowance for daily writing help, final summaries and presentation generation.
- Premium enterprise administration for multi-branch businesses.
- Priority support, data migration or custom reporting.
- Future API/integration work for large institutions or official bodies.

Avoid advertising unlimited AI. Sell a clear allowance and meter usage so the feature cannot create an uncontrolled bill.

### Pricing to validate

The following are discovery bands, not approved public prices:

| Item | Planning band |
| --- | ---: |
| Annual institution platform licence | ₦1.5m–₦4m |
| First-year onboarding and roster import | ₦250k–₦750k |
| Active students above the included band | ₦2,000–₦5,000 per student/year |
| AI report/deck allowance | ₦500–₦1,500 per student/cycle |
| Custom logbook template | Quoted after inspecting the source document |

Validate these bands with at least three institutions before publishing them. A pilot may be discounted, but its contract should show the normal price, pilot duration, student cap, support scope and what success allows SIWIT to publish as a case study.

### Pricing formula

For each plan, calculate:

`minimum annual price = (allocated infrastructure + payment fees + onboarding labour + support labour + compliance allocation) ÷ (1 − target gross margin)`

Target at least 70% gross margin after direct support stabilises. Infrastructure alone is too small a basis for pricing; onboarding, support and institution-specific document work are the real delivery costs.

## 7. Recommended production architecture

| Layer | Recommended service | Purpose |
| --- | --- | --- |
| Public site and dashboards | Next.js on Vercel | Marketing pages, role dashboards and server endpoints |
| Edge security | Cloudflare | DNS, TLS, CDN, DDoS protection, WAF, bot and rate controls |
| Database and identity | Supabase | PostgreSQL, Auth, row-level security and audit data |
| File storage | Supabase private Storage | Logos, profile photos, work photos, templates and generated files |
| Transactional email | Resend | OTPs, magic links, invitations and notices |
| Institution payments | OPay | Transfer/checkout, webhook confirmation and reconciliation |
| Workplace discovery | Curated directory plus Google Maps/Places | Course-related search and branch selection |
| AI | Gemini API, paid tier | Structured writing help, summaries and presentation outlines |
| Document generation | Background job worker | Deterministic PDF/PPTX generation from approved templates |
| Monitoring | Vercel/Supabase logs plus an error tracker | Errors, latency, job failures and alerts |

Use `siwit.com.ng` as the canonical registered domain, with `app.siwit.com.ng` and `admin.siwit.com.ng` as subdomains. Subdomains do not require separate domain purchases.

## 8. Hosting and service costs

Prices below are public list prices checked on 29 September 2026, in USD before tax unless stated otherwise. They will change, and foreign-currency billing creates NGN exchange-rate risk.

### Fixed launch baseline

| Service | Recommended launch plan | Monthly list cost |
| --- | --- | ---: |
| Vercel | Pro | $20, with $20 included usage credit |
| Supabase | Pro | $25, including one Micro project's $10 compute credit |
| Cloudflare | Pro, annual billing | $20 |
| Resend | Pro, 50,000 emails | $20 |
| Fixed baseline |  | **$85/month** |
| Fixed baseline annualised |  | **$1,020/year** |

Vercel lists Pro at $20/month and includes $20 of usage credit. [Vercel pricing](https://vercel.com/pricing)

Supabase Pro starts at $25/month and includes 100,000 monthly active users, 8 GB database disk, 250 GB egress, 100 GB file storage and seven days of daily backups; paid plans include $10/month compute credit for one Micro project. [Supabase pricing](https://supabase.com/pricing)

Cloudflare Pro is $20/month when billed annually or $25 month-to-month and includes CDN, unmetered DDoS protection, TLS and WAF features. [Cloudflare plans](https://www.cloudflare.com/plans/)

Resend Pro is $20/month for 50,000 transactional emails, with additional email buckets at $0.90 per 1,000. [Resend pricing](https://resend.com/pricing)

This baseline excludes VAT/taxes, foreign exchange spread, domain registration, payment fees, maps usage, AI usage, monitoring upgrades, legal work and people.

### Sensible pilot capacity assumption

For 500 students over 24 weeks:

- Five entries per week produces about 60,000 daily entries.
- One compressed 500 KB photo per week produces about 12,000 photos or roughly 6 GB.
- The database text is small relative to images.
- Supabase Pro's included 100 GB file storage is sufficient for this pilot, provided uploads are compressed and originals are not duplicated unnecessarily.
- Resend's 50,000 emails per month is ample if OTP resend abuse is rate-limited.

### Variable costs and thresholds

- Supabase includes 100 GB file storage, then lists storage at about $0.021 per GB-month; 250 GB egress is included, then $0.09/GB. It includes 100,000 MAU, then $0.00325/MAU. [Supabase billing details](https://supabase.com/docs/guides/platform/billing-on-supabase)
- Google Maps/Places is pay-as-you-go. As of the checked price list, Nearby Search includes 5,000 monthly events and then costs $32 per 1,000 in the first paid tier; Autocomplete has a 10,000-event free cap and then costs $2.83 per 1,000. Use an internal curated directory and request only necessary fields so repeated broad searches do not become a major bill. [Google Maps Platform price list](https://developers.google.com/maps/billing-and-pricing/pricing)
- OPay's public integration responses expose transaction and settlement fees, but its public documentation does not publish a universal online-merchant rate. Obtain a written commercial quote and model the expense as `percentage × collected revenue + fixed fees/refunds`. Do not build the margin model around a sample fee in API documentation. [OPay order details](https://documentation.opayweb.com/doc/offline/query-order-detail.html)
- Register the main domain and, if worthwhile, one defensive typo. Cloudflare Registrar advertises at-cost registration starting at $7.85, but `.com.ng` availability and pricing depend on the registrar. [Cloudflare plans and registrar](https://www.cloudflare.com/plans/)

### Gemini cost model

Use the paid Gemini API for real student data. Google's current pricing page states that paid-tier data is not used to improve its products, while free-tier data may be; the final vendor agreement and data-processing terms must still be reviewed. Gemini 3.5 Flash-Lite is positioned for high-volume simple processing at $0.30 per million input tokens and $2.50 per million output tokens. Batch processing halves those token prices. [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)

An illustrative final report using 30,000 input tokens and 5,000 output tokens on Flash-Lite costs about:

`(30,000 ÷ 1,000,000 × $0.30) + (5,000 ÷ 1,000,000 × $2.50) = $0.0215`

A report plus a similarly sized presentation outline should remain only a few US cents per student before image tokens, retries and document-job compute. Daily AI assistance can cost more because it runs many times, so give each institution a quota and process final documents in batch where delay is acceptable.

### Costs people often omit

- Development and product design.
- Institution onboarding, roster cleaning and training.
- Customer support during sign-in, submission and completion peaks.
- Legal review, contracts, privacy notices and data-processing agreements.
- Security assessment and periodic penetration testing.
- Accounting, tax, CAC/company administration and payment reconciliation.
- Email/domain reputation work and support for undelivered OTPs.
- Monitoring, incident response and off-platform backup storage.
- File moderation, abuse handling and appeals.
- Institution-specific logbook mapping and regression testing.
- Refunds, charge disputes and OPay settlement differences.
- Laptop, connectivity, travel, sales visits and training materials.
- Foreign-exchange movement on USD-denominated services.

Keep these as separate budget lines. Do not bury founder labour in “free hosting.”

## 9. AI design: where Gemini helps

### Recommended model routing

- Gemini Flash-Lite: daily text cleanup, extracting structured fields, simple summaries and notification drafts.
- Gemini Flash: final report planning, presentation narrative and harder source reconciliation.
- Deterministic code: PDF/PPTX layout, institution template placement, page numbering, filenames and permissions.

The AI should return structured JSON containing source entry IDs, dates, proposed wording and selected permitted image IDs. The document worker then renders the output. This makes every generated statement traceable to the student's entries.

### Allowed AI functions

- Improve clarity while preserving the student's meaning.
- Summarise selected dated entries.
- Suggest a report or slide outline.
- Select relevant student-provided images from permitted records.
- Draft supervisor remarks for the supervisor to edit and approve.
- Detect missing information and ask the user to complete it.

### Prohibited AI functions

- Inventing work, attendance, dates, tools, photos or supervisor comments.
- Automatically grading a student.
- Signing or approving for a human.
- Silently changing a student's quote.
- Generating “evidence” images.
- Sending private student data to a free or consumer AI interface.

An AI-generated image warning should be a review signal, not a verdict. If a student needs a diagram, the interface can recommend Excalidraw and explain that a self-created labelled diagram may be accepted under the institution's rules.

## 10. Security and privacy plan

Cloudflare protects the edge, but it does not replace application authorisation. Security must exist at every layer.

### Required controls before a real pilot

- Tenant isolation through PostgreSQL row-level security on every institution-owned table.
- Private storage buckets and short-lived signed URLs.
- Server-side checks for every sensitive action; no trust in a role stored only in the browser.
- Short-lived, hashed, single-use OTPs with attempt limits and resend cooldowns.
- One-use magic links with expiry and an audit record.
- MFA and fresh authentication for owners, billing changes, exports and revocation.
- Role and branch scoping for enterprise staff.
- Rotating sessions, device records and immediate revocation.
- Rate limits on sign-in, OTP, uploads, search and AI endpoints.
- File type, size and content validation; malware scanning before files become available.
- SHA-256 content hashes to detect cross-week duplicate photos.
- Encryption in transit and provider-managed encryption at rest.
- Secret management with separate development, preview and production credentials.
- Immutable audit events for invites, role changes, approvals, edits, exports and privileged access.
- Tested database backup and restore procedure, plus an independent export of critical records.
- Error monitoring that redacts OTPs, tokens, report content and other personal data.
- Incident response contacts and a documented breach-handling process.

Cloudflare Free already includes CDN, TLS, DDoS protection and a WAF; Pro adds a more suitable professional-site tier and remains inexpensive at $20/month annually. Start with Pro for a live pilot, configure managed rules, block obvious bots, and rate-limit authentication and upload endpoints. [Cloudflare plans](https://www.cloudflare.com/plans/)

SIWIT processes identity, education, workplace and image data. The Nigeria Data Protection Act 2023 and the NDPC's General Application and Implementation Directive should be part of the launch review. The GAID explicitly applies to processing personal data of people in Nigeria and operationalises controller/processor obligations. Obtain Nigerian privacy counsel or a qualified data-protection professional before live school use. [Nigeria Data Protection Act](https://ndpc.gov.ng/download/nigeria-data-protection-act-2023) and [NDPC GAID 2025](https://ndpc.gov.ng/wp-content/uploads/2025/07/NDP-ACT-GAID-2025-MARCH-20TH.pdf)

Before launch, define the lawful basis for each data type, controller/processor responsibilities, data retention, student rights, cross-border transfers, sub-processors, deletion and incident notice. Account for students who may be under 18. Retention must be agreed with each institution rather than guessed in code.

## 11. Payment and entitlement rules

1. Institution selects or renews a plan.
2. The server creates an OPay transaction with a unique reference.
3. The institution completes payment.
4. The server verifies OPay's signed webhook and independently queries the transaction where needed.
5. A successful, correctly valued and previously unused payment creates a 365-day entitlement.
6. Webhooks are idempotent; repeated delivery cannot add multiple years accidentally.
7. Failed, pending, reversed or mismatched transactions do not activate access.
8. Finance staff can reconcile gross amount, OPay fee, settlement amount, payment reference and entitlement.

Never activate a plan because the browser returned to a “success” URL. Only verified server-side payment state can grant access.

## 12. Data model overview

The production database should contain at least:

- organisations, institution profiles, enterprise profiles and branches;
- users, memberships, roles, invitations, devices and sessions;
- student rosters and student profiles;
- workplace requests, decisions, training relationships and change history;
- daily entries, attendance claims, supervisor reviews and weekly decisions;
- work-photo assets, hashes, week assignments and review flags;
- concerns, notices and recipient/read state;
- logbook templates, template versions and student template assignments;
- completion checks, supervisor questionnaire answers and signatures;
- generated reports, presentation jobs, source references and download history;
- plans, payments, settlements, entitlements and invoices;
- audit events and privileged-support access.

Every tenant-owned record needs an organisation identifier. Records that cross tenants, such as a workplace supervising students from several schools, need explicit relationship tables rather than broad access to either tenant.

## 13. Rollout plan

### Phase 0 — presentation prototype

Current state. Demonstrate the flow and collect stakeholder feedback. Keep all data fictional and label OTP and payment actions as simulations.

### Phase 1 — controlled institution pilot

- One verified institution and a limited student cohort.
- Supabase production project, real email OTP, private storage and audit logging.
- Owner onboarding, staff/student invitations and revocation.
- One institution template.
- Curated workplaces, acceptance and supervisor assignment.
- Daily entries, weekly photos and supervisor review.
- OPay test environment, then live payment after merchant approval.
- Export/backup and support runbook.

### Phase 2 — production readiness

- Multiple schools and enterprises with proven tenant isolation.
- Template versioning and background PDF/PPTX jobs.
- Paid Gemini integration with quotas and human review.
- Security assessment, privacy compliance work and incident response exercise.
- Monitoring, cost alerts, recovery testing and documented service targets.

### Phase 3 — scale

- Multi-branch enterprise administration.
- Institution APIs or SIS imports.
- Better workplace directory and capacity signals.
- Advanced reporting and consent-aware image selection.
- Formal ITF conversations only when the product has evidence and an agreement path.

## 14. Metrics that show whether SIWIT works

- Percentage of invited students who activate successfully.
- Median time from workplace request to acceptance.
- Weekly entry completion rate.
- Percentage of attendance claims reviewed by supervisors.
- Missing-photo and returned-week rate.
- Completion export success rate.
- OTP delivery and verification success rate.
- Support tickets per 100 active users.
- Institution renewal rate and annual recurring revenue.
- Gross margin after support and document work.
- AI cost per completed student and AI suggestion acceptance/edit rate.
- Security events, unauthorised-access attempts and recovery-test results.

## 15. Decisions still required

1. Confirm ownership and DNS control of `siwit.com.ng`.
2. Choose the first institution and obtain written pilot authority.
3. Set the pilot student cap and commercial terms.
4. Obtain OPay merchant pricing and settlement terms in writing.
5. Approve the institution's logbook source and printing/stamping rules.
6. Decide the retention period with the institution and privacy adviser.
7. Decide whether students under 18 require a separate consent/notice flow.
8. Decide whether final AI report/deck usage is included or sold as an add-on.
9. Define support hours and who handles failed OTPs or disputed records.
10. Complete a data-protection and security readiness review before real student data is imported.

## 16. Recommended immediate business position

Present SIWIT as a controlled digital workflow for schools, students and workplaces, with institution-specific printable records. Lead with fewer missing logbooks, clearer supervision, school visibility and easier end-of-training reporting. Avoid selling the AI as the product; AI is a paid assistance layer, while the defensible product is verified identity, workflow, records, template compatibility and institutional trust.

For the first pilot, quote a fixed institution package with a student cap and defined onboarding rather than public self-service pricing. Measure actual support hours, email volume, storage, AI usage and document work for one full cycle. Use those numbers to set the permanent plan instead of pricing from cloud hosting alone.
