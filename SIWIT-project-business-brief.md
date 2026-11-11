# SIWIT app — product, operations and business brief

Prepared 29 September 2026; account-flow implementation status updated 1 October 2026. This brief describes the intended production product. The current repository is a browser-local presentation prototype: its people, institutions, workplaces, OTPs, billing and records are fictional. SIWIT is not an official ITF system and must not imply endorsement by ITF or Caritas University. [The account and access contract](siwit-account-access-contract.md) governs verification, business-staff district/location/branch delegation, scoped role removal and protected ownership. The shareable PDF is refreshed from this source.

Latest pilot baseline: [small-business onboarding and Add supervisee](siwit-small-business-supervision-flow.md). Start through school/student introductions, ask organisation size and training type, let the director own and supervise in one named account, then connect students through their one-time consent codes. This journey is now implemented with fictional browser-local records. Student Requests and the previous four-stage checklist are removed from the active demo; enterprise hierarchy is optional advanced administration. Live OTP, independent business/site/representative verification, a shared registry/database, private record access and transactional acceptance with durable notifications remain to be built.

## 1. Executive summary

SIWIT is a multi-tenant platform for running the practical side of Nigerian SIWES/industrial training. It connects four parties:

1. A school authorises its students and staff.
2. A student chooses a course-related workplace and asks that workplace to accept them.
3. A named workplace supervisor confirms the training, reviews the student's work and attendance, and completes the supervisor portion of the logbook.
4. The school monitors progress, communicates with its students, and receives final records.

There is no school-controlled placement flow. The student chooses a desired training centre. The workplace accepts or declines based on relevance and capacity. The institution observes and administers its students but does not approve the student's choice.

The core business is institution-funded software. A school pays for 365 days of access and covers its students' core use. Additional revenue can come from onboarding, optional AI allowances, premium enterprise administration and custom integrations. Students should not need to pay to submit compulsory SIWES work.

The recommended production stack is Next.js on Vercel, Supabase for PostgreSQL/Auth/private file storage, Cloudflare for DNS/CDN/WAF and abuse protection, Resend for transactional email, OPay for institution payments, Prembly for server-side CAC business-registration lookup, and Gemini for tightly scoped writing and document assistance. Prembly was selected for the backend plan on 19 October 2026; production access, pricing and integration remain unverified. Follow [the KYB backend plan](siwit-prembly-kyb-backend-plan.md).

## 2. Product boundaries

### What SIWIT does

- Verifies that students and staff were invited by an authorised institution or enterprise.
- Helps students find and record a course-related desired workplace.
- Lets an authorised workplace supervisor accept a student-issued code and add that consenting student as a supervisee, recording employer acceptance and their named assignment together.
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

The SIWIT operator approves, returns for information, rejects, suspends and restores both institutions and businesses, recording evidence, reasons, actor and timestamps. Approval establishes organisation identity and the named first owner's authority. An applicant can complete onboarding while pending, but cannot activate invited users, load real rosters, accept placements or sign. Owners cannot self-verify. Platform support must not casually browse student records; privileged access must be scoped, logged and justified.

### Institution owner and staff

Only Institution and Business offer public registration. Institution approval checks who is authorised to operate the school's account once; it does not repeat school accreditation. A formal school participation/appointment record can satisfy that check without a duplicate review. School-domain mailbox access alone cannot prove authority. Each owner is a named person who signs in with their verified email and OTP; the official school mailbox remains an onboarding/contact channel.

The owner invites/removes staff and assigns operational roles. Staff with Roster Manager permission add eligible students with email, registration/matriculation number, department/course and session. Staff use their own invited personal or individual work email and OTP; they do not sign up again. Reviewer, Visiting Officer, Announcement Publisher, Template Editor and Billing Manager permissions are explicit, not rights granted to every staff member.

An institution owner can appoint a Staff Access Manager who invites/removes ordinary staff and grants approved operational roles within delegated departments/sessions. That manager cannot change owners, protected managers, their own permissions or a wider scope. Access management alone does not grant student-work access. Institution Access Manager appointments/removal remain owner-only. Ownership transfer requires verified recipient acceptance and fresh owner authentication; ordinary removal cannot remove the last owner.

### Business owner, district/location staff and workplace supervisors

For the small-business pilot, ask declared Small/Medium/Large size, organisation internship / skills-training centre / both, actual site and whether the director supervises personally. Platform admin checks business identity, website, controlled business email, physical training site and representative authority once. A map pin or website alone is insufficient. A named director may explicitly accept owner, supervisor and site-scoped accept-and-supervise grants together, without self-invitation or extra staff. Otherwise invite one named supervisor using a personal or individual work email. Being business staff alone does not make someone a supervisor.

The following enterprise model is retained for later expansion, outside mandatory pilot setup. One business can use optional district/location units above its physical branches: Business → Lagos District → Ikeja Location → Branch A. Small businesses use one actual site directly. Owners delegate District, Location and Branch Access Managers so local staff handle supervisor appointments/role removal, staff access and authorised intake/assignment work. Supervisor-role grant and removal are explicit permissions, separate from intake, student assignment and signing. Routine authorised local actions need no fresh owner or platform approval.

An explicitly authorised District Access Manager can appoint/remove permitted subordinate Location/Branch Access Managers within its district; an authorised Location Access Manager can delegate permitted Branch Access Managers. Passing delegation rights onward requires the owner's policy to allow the lower level. No manager can change themselves, their owner, peer/senior managers, another business or wider scope. Institution manager appointments keep their separate owner-only rule.

Use stable unit IDs, explicit descendant scope and a current acyclic same-business tree. Unit moves require structure permission at the common ancestor, an access-impact preview and audit. Inherited access changes immediately after moves; explicit branch grants and historical placements keep their IDs. Geography/map proximity cannot grant permission. Each capability stays paired with its own scope. New physical training branches still require approval before trusted placement/signing.

In the later enterprise path, intake permission accepts requests and assignment permission appoints existing authorised supervisors; grant them separately. In the pilot, explicit accept-and-supervise permission allows a supervisor to accept a code addressed to themselves at their authorised site and establish only their own assignment. A supervisor can have students from several schools but sees only assigned student/site/period records. Ownership or team-management rights alone cannot sign or redeem. Student consent does not grant supervisor authority or permit self-review through another role.

Separate Remove supervisor role, Remove from unit and Remove from organisation. Removing a supervisor role closes affected signing assignments but retains authorised staff/intake/manager duties. Unit removal preserves other permitted grants; organisation removal preserves other organisations' memberships. Block future access from existing sessions and explicitly hand over unfinished work. Supervisor replacement requires a dated accepted assignment; unseen earlier work is not automatically certified. Accepted subordinate appointments are organisational grants reviewed separately when their inviter leaves; pending invitations outside remaining authority are invalidated. Follow [the full permission matrix and removal checks](siwit-account-access-contract.md).

Local staff get their scoped team, supervisor-role status, request/assignment and handover queues with local reminders. The owner gets authorised aggregate operations and escalation visibility, rather than having to process every local decision. Management access alone does not expose student logbooks or permit signatures.

### Student

Authorised roster staff first add the student's email to the school's roster. A rostered student verifies that email with OTP, claims only that record and completes missing fields such as matriculation number, course and optional passport photograph. An unrecognised email cannot obtain student, staff or supervisor access and is directed to contact the school/employer or register an Institution/Business.

For every returning user, one email-first sign-in screen sends an OTP, then resolves active memberships after authentication. The app opens the permitted Student, owner, staff or supervisor experience; people with several memberships choose the organisation and role. Permissions cannot combine across organisations. Platform admin is provisioned privately.

## 4. End-to-end operating flow

### A. Institution setup

1. Platform admin records the one-time institution/owner-authority approval, reusing existing formal school participation evidence where available.
2. The named owner authenticates their verified email with OTP.
3. The owner configures branding, departments and session, invites staff, assigns roles and optionally delegates Staff Access Managers.
4. Roster Managers upload or enter eligible students within their scope; owners/Access Managers can remove ordinary staff under the protected-role rules.
5. A Template Editor can prepare the school's format and preview; the owner publishes the approved template or chooses SIWIT's standard.
6. Announcement Publishers send scoped notices. Students see the institution as sender; the audit view records the sending staff member.

### B. Student registration and workplace selection

1. The student signs in with a rostered email and OTP.
2. The app loads school-provided details and asks for missing information.
3. The student selects a course-related verified site and named authorised supervisor, or shares a workplace-onboarding link with a missing business. A map marker never guarantees a slot or school eligibility. Relevant organisation internships and skills-training centres can enter the registry.
4. The student reviews the named supervisor, business/site, period and schedule and explicitly generates a single-use supervision code. It is bound to those terms, expires and can be revoked; a permanent Student ID cannot authorise linking.
5. The intended supervisor signs in, opens Add supervisee, enters the code and chooses Accept and add supervisee after checking capacity and the minimal student/period preview. Current site-scoped accept-and-supervise authority is required. Decline grants no ongoing access; changed terms require fresh student consent/code.
6. One transaction records acceptance, the dated assignment, code consumption and a notification event. The student sees the confirmed business/site/supervisor and known logbook details are prefilled with provenance. Future starts are Scheduled and notifications use the agreed date; linking invents no attendance or signatures. There is no mandatory Student Requests queue or separate unchanged-terms confirmation.
7. A centre change follows the school's applicable written permission rule and uses a fresh code for the new verified site/supervisor. Generating it alone does not end the existing placement. Acceptance commits non-overlapping dates, preserving old work, signatures and reviewer scopes without disclosing unrelated old-centre evidence.

### C. Daily work and attendance

1. The student opens one daily logbook form.
2. The student claims attendance for the work date and describes the work in their own words. No exact arrival time is required.
3. Skills or tools used are optional. Preserve the student's own description, such as, “I updated the workplace website using WordPress.” Do not insert an arrival time into it.
4. The student may attach work photos. A photo is optional on an individual day, but at least one is required for each worked week before completion.
5. The app rejects the same file across different weeks by stored file hash, and also gives a clear filename-based warning. A renamed duplicate is still caught by its hash.
6. The named supervisor confirms or disputes attendance and reviews the entry. When quoting the student's entry, the review preserves the student's wording rather than rewriting it as the supervisor's statement.

### D. Weekly review and concerns

1. The supervisor reviews the week's entries and work photos.
2. The supervisor approves the week or returns it with a reason.
3. Concerns can be handled through the agreed support/oversight process. A dedicated Incidents page remains deferred; any future report must identify the actual student/institution within scope.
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

### Workplace supervisor dashboard

- Add supervisee as the first clear home action, with a Supervision code input and minimal valid-code preview.
- Students assigned to the signed-in supervisor.
- Daily attendance and entry review.
- Weekly review with the supervisor's own remark, name, captured signature and actual sign-off date.
- Student assessment.
- Profile/help; no Student Requests or Incidents page during the pilot.
- Business-staff duties only through separate explicitly granted roles and district/location/branch scope; supervisor status alone grants no team administration.

The workplace is already the training centre, so it should not have a redundant Training Centre menu. There is no print action for supervisors.

### Business management dashboard: owner and staff views

- Pilot owner verification/status, declared size/training type, company website/profile and approved actual site. A director who supervises has an obvious route to Add supervisee through the same named account.
- Map publication and dated intake capacity as separate states.
- Optional staff/supervisor invitations and removal with explicit site-scoped permissions; no compulsory hierarchy or Student Requests queue.
- Later enterprise views show actual local role/scope, subordinate delegation, request/assignment/handover queues and access impacts under the existing account contract.
- Owner aggregate operations/escalations, protected ownership transfer and audit history; reviewing student work needs separate authority.

### Institution owner dashboard

- No Student Requests, standalone Logbooks or Final Reports destination. Student progress changes from In progress to Download report only after IT completion; show scoped placement status without a workplace-approval task.
- One-time owner-authority verification and institution profile.
- Departments/sessions, staff invitations/removal, role/scope editing and protected Staff Access Managers.
- Institution progress oversight, approved template publishing and ownership transfer.
- Billing/renewal, controlled account recovery and access audit.

### Institution staff dashboard

- Student roster and student information entry for Roster Managers.
- Ordinary staff invitations/removal only for delegated Staff Access Managers.
- Scoped progress, concerns and final report review for Reviewers.
- Assigned institutional visits for Visiting Officers and notices for Announcement Publishers.
- Template drafting for Template Editors; approved publication remains with the owner.
- Subscription/invoices/payment status for Billing Managers; these rights alone expose no student work.

The institution header shows the school name and “Institution”; a signed-in operator is identified beneath it as “Staff” or the assigned institutional role.

### Platform administration

- Institution and business evidence review, approval/return/rejection, suspension and restoration.
- Controlled named-owner onboarding/recovery with verified-email activation.
- Tenant, plan and payment management.
- Security, abuse and audit review.
- Support tools with controlled impersonation or support access.
- Template transcription/validation support and version history; school publication remains with its owner.
- Operational metrics without exposing unnecessary student content.

## 6. Revenue model

### Primary revenue

The institution buys a 365-day SIWIT subscription through OPay. Core student and supervisor workflows are covered by that institution plan. Expiry blocks student-data/review/export access for institution owners and all staff roles, while students and assigned supervisors continue their authorised core work. Authorised billing, controlled recovery and access revocation remain available; new invitations and expanded roles wait for renewal. Preserve work throughout the lapse. Any future grace period requires an explicit commercial decision.

The best commercial structure is:

`annual institution fee + active-student allowance/overage + first-year onboarding + optional modules`

This is better than charging every student individually because the school controls eligibility, needs the final records and is the organisational buyer.

### Additional revenue

- First-year onboarding and data-import fee.
- Custom logbook template setup when a school's format needs mapping and testing.
- Optional AI allowance for daily writing help, final summaries and presentation generation.
- Premium enterprise administration for district/location/branch units, local business-staff roles, delegated access managers and scoped operational reporting.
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
| Transactional email | Resend | OTPs, email-bound invitation claims and notices |
| Institution payments | OPay | Transfer/checkout, webhook confirmation and reconciliation |
| Business-registration verification | Prembly Basic CAC; Advanced when needed | Registry evidence for admin KYB review; does not establish representative authority, site approval or supervisor permissions |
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

- Prembly is a variable business-onboarding cost outside the fixed hosting baseline. Budget billable Basic/Advanced attempts, applicable fees/taxes and manual-review labour; confirm current rates, retry charges and minimum funding before production. No current price is assumed. Reuse valid business checks across student attachments under the review policy. See [cost and procurement gates](siwit-prembly-kyb-backend-plan.md#cost-and-procurement-gates).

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
- Email-bound, single-use invitation claims with expiry, current-delegation checks and an audit record.
- MFA and fresh authentication for owners, billing changes, exports and revocation.
- Explicit capability/scope pairs, institution department/session scoping, approved business-site scope, protected owners and accepted student/period reviewer assignments. Business district/location/branch trees, peer/senior protections and subordinate-manager delegation apply when later enterprise mode is introduced.
- Bound one-use supervision-code consent, expiry/revocation, atomic acceptance/assignment/code consumption/notification persistence, retry deduplication, transfer conflicts and source-backed profile snapshots.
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

The 19 October KYB addition requires durable business-verification attempts/evidence and separate admin decisions: application revision, entity type/number, provider reference, normalized registry outcome, actor/time and review reason. Keep evidence private and retention-limited. Provider success never creates organisation approval or signing rights. Reuse existing verification/audit records where suitable; see [the detailed plan](siwit-prembly-kyb-backend-plan.md#persistence-privacy-and-request-safety).

The production database should contain at least:

- organisations, institution profiles, enterprise profiles, same-business district/location units, parent relationships and physical branches;
- users, multiple organisation memberships, scoped capability grants, allowed subordinate-manager role/capability subsets, delegation provenance, invitations, role/unit/membership revocations, ownership transfers, devices and sessions;
- organisation verification applications, evidence references, decisions, suspension/restoration and publication state;
- student rosters and student profiles;
- declared organisation size/training type, approved sites, consent versions, supervision-code digests/expiry/status, dated training relationships/assignments, profile snapshots, notification outbox and change history; enterprise workplace requests/decisions are later scope;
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

Current state. The demonstration includes small/medium/large and training-model onboarding, one-account director supervision or named site-scoped supervisor invitations, student consent codes, Add supervisee acceptance/decline and source-backed Caritas logbook prefill. Supervisor reviews retain the named assignment, weekly remark, signature and actual signing date. The earlier request/branch-selection/confirmation journey is removed. Collect stakeholder feedback using fictional data; label verification, OTP, payment and browser persistence as simulations. Production identity, independent evidence checks, private durable records, server transactions and reliable email/notification delivery are not supplied by this phase.

### Phase 1 — controlled institution pilot

- One verified institution and a limited student cohort.
- Supabase production project, real email OTP, private storage and audit logging.
- Prembly Basic CAC server integration, Advanced escalation, matched-status checks and independent representative/site review with audited admin decisions. Complete sandbox validation and vendor/commercial approval before a controlled live trial; route failures to manual/retry review.
- One-time owner-authority approval, role-aware institution/business staff invitations, local supervisor-role removal, rostered student claims and protected ownership transfer.
- One institution template.
- School/student-referred verified small businesses and skills-training centres, one-person director/supervisor onboarding, one-time codes and atomic Add supervisee acceptance/assignment/notifications with factual logbook prefill.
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

- District/location/branch business-staff administration with subordinate-manager delegation, scoped queues, aggregate owner reporting and audited unit moves.
- Institution APIs or SIS imports.
- Better workplace directory and capacity signals.
- Advanced reporting and consent-aware image selection.
- Formal ITF conversations only when the product has evidence and an agreement path.

## 14. Metrics that show whether SIWIT works

- Percentage of invited students who activate successfully.
- Business introductions converted to verified accounts, and onboarding/support time per business.
- Percentage of one-person centres completing onboarding without extra staff setup.
- Median time from student code generation to authenticated supervisor acceptance, with expired/declined links measured separately.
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


## 30 September account and employer acceptance revision

The latest small-business pilot works without a SIWES API: school-led business introductions, declared size/training-type onboarding, one-time platform verification, a director who can supervise in one named account, and student-issued codes redeemed through Add supervisee. Routine school workplace verification, Student Requests and mandatory enterprise hierarchies are absent. Use [the supervision specification](siwit-small-business-supervision-flow.md) for linking/prefill/transfer requirements, [the supervisor pilot plan](siwit-supervisor-pilot-plan.md) for school adoption/sign-offs and [the account contract](siwit-account-access-contract.md) for identity and permissions. Larger delegation/request models remain future expansion. Official integration is optional and requires an actual agreement.
