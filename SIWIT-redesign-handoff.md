# SIWIT project overview and redesign handoff

Working-tree snapshot, 4 December 2026. Use the [redesign agent brief](#redesign-agent-brief) with the product rules and screen inventory below.

## The product

SIWIT helps Nigerian universities manage students’ industrial training under the Student Industrial Work Experience Scheme (SIWES). University offices need to see which students are eligible, placed, keeping up with logbooks, receiving supervisor sign-offs and ready for final submission. Students need a reliable way to record their work and know what is holding up their record. Workplace supervisors need to connect to the right students and complete reviews quickly. Employers manage training sites and named supervisors. SIWIT’s placement desk and platform administrators onboard organisations, verify authority and handle exceptions.

The pilot is school-led. Start with participating universities and the workplaces needed for their students. The directory helps discover actual training sites. A listing, site verification, school/course eligibility and open capacity are distinct facts. SIWIT is independent of the Industrial Training Fund (ITF). The product has a university waitlist and a fictional walkthrough. The business model proposes a 365-day institutional subscription with core student and supervisor access covered. Onboarding, custom logbook setup, AI allowances and advanced business administration are optional commercial proposals. Use approved pricing and claims in public copy. [Project and business brief](SIWIT-project-business-brief.md) · [Pilot flow](siwit-small-business-supervision-flow.md)

## People and permissions

| Who | How they enter | Main responsibility and scope |
| --- | --- | --- |
| Student | University adds them to the eligible roster. Student verifies their email and confirms the school-provided particulars. | Own placement consent, daily work and attendance claims, work photos, submissions and export. School controls academic identity, including name, matriculation number, department and session. |
| Workplace supervisor | Named invitation to their own email at an approved site. | Add students when explicitly authorised for that site, review the work dates they supervised, record attendance decisions, sign weeks and complete final workplace assessment. One supervisor may have students from several schools. |
| Business owner | Public Business registration and verification, or assisted onboarding. | Manage the organisation, approved sites, supervisor invitations, access and handovers. Signing requires an explicit supervisor role and assignment on a separate account. |
| Business staff | Invitation to a named, scoped account. | Perform granted actions at the relevant site or organisational unit. Optional staff management fits the pilot. District/location/branch delegation is an expansion. |
| Institution owner | Public Institution registration or a platform-admin-assisted designation and owner claim. | Manage their university, staff access, roster, reporting, template assignment and billing according to authority and entitlement. |
| Institution staff | Named invitation to a school and applicable scope. | Roster, review, visits, notices, template work, billing and access management are delegated separately. Scope can be school, faculty, department or programme. |
| Platform admin / placement desk | Private provisioning. | Verify organisations, triage the waitlist, assist with onboarding, record authorised payment or template actions and resolve exceptions with an audit trail. Academic authors and workplace signers retain their own authority. |
| Public visitor | Website, demo or waitlist. | Learn how SIWIT works, try sample workspaces, express pilot interest or apply as an organisation. |

Each email account has one active role. A user with the same role in multiple organisations selects the organisation after authentication. OTP proves control of an email. Organisation approval, a valid invitation or roster record, explicit capability, applicable resource scope, entitlement and assignment determine the actions available after sign-in. The demo’s role previews are for presentation. [Account and access contract](siwit-account-access-contract.md)

## End-to-end journeys

```mermaid
flowchart TD
  Public[SIWIT public site] --> Waitlist[Pilot waitlist]
  Public --> Apply[University or business application]
  Waitlist --> Verify[Placement desk and admin verification]
  Apply --> Verify
  Verify --> School[University adds eligible students]
  Verify --> Business[Business invites named site supervisor]
  School --> Claim[Student claims school roster record]
  Business --> Link[Student consents and supervisor accepts code]
  Claim --> Link
  Link --> Daily[Student records work and attendance]
  Daily --> Weekly[Supervisor reviews and signs each week]
  Weekly --> Progress[University follows readiness and records its own visits]
  Weekly --> End[Workplace final assessment]
  Progress --> Report[Completed logbook or report]
  End --> Report
```

1. **University joins the pilot.** A representative can join the waitlist, apply directly or be contacted by the placement desk. Platform admin checks the organisation and the named representative’s authority. The verified owner claims access, activates the school’s entitlement when applicable, sets up staff access and adds the roster. A student signs in with their rostered email and confirms the record. Show school contact and correction paths for a missing or incorrect roster entry.
2. **Employer joins and appoints a supervisor.** The owner supplies the business profile, declared organisation size, training model and physical site. Admin checks the business, applicant and training site. The verified owner sends an invitation to a named supervisor’s separate email. The claim shows site and scope. The authority to accept supervisees is explicit and site-specific, as is sign-off authority.
3. **Student connects a placement.** After agreeing a training site, supervisor, dates and workdays with the workplace, the student checks the terms and generates a one-time supervision code. The supervisor signs in, opens **Add supervisee**, previews only the agreed particulars and accepts or declines. Acceptance creates the dated assignment, consumes the code and records a notification. A future start is **Scheduled** and work begins when the period starts. The student can see a code awaiting acceptance, cancel it or generate a replacement. Use the actual training site and named supervisor in the logbook snapshot. The school sees placement status and handles any school-specific transfer permission separately from routine placement linking. Keep the small-business path direct through the named supervisor. Enterprise intake and Student Requests are deferred.
4. **Student records daily work.** One dated entry covers the work description and the attendance claim. Skills/tools are optional. Attendance begins with a day, without exact arrival times or location check-in. A waiting student may keep drafts. Show missing work, next scheduled day, submission status and a way back to the specific entry. The current demo checks for at least one work photo each worked week and rejects reused photo files across weeks. Display evidence requirements and upload errors near the relevant week.
5. **Workplace supervisor reviews.** Open a named supervisee and work week, review daily records and attendance, confirm or return work as applicable and sign the weekly review with the supervisor’s name, remark, signature and actual sign-off date. Provide reopening or revision handling according to the reviewed version. Keep already signed content and original attribution visible. A supervisor can complete an overdue review for an authorised period under school policy. A tokenised review demo offers a shorter phone workflow with attendance, sign or return.
6. **University follows progress and completion.** University staff see students within their school and permission scope, identify missing work or sign-offs, post notices and record their own visits. A completed student record can be opened from **Training progress → Download report** in the current shared view. The workplace supervisor supplies the final workplace assessment. Keep these steps distinct in the redesigned progress record so each party can see who acts next.
7. **Student produces the document.** Preview the correct school format and resolve outstanding facts, submissions or signatures. SIWIT Standard is the fallback. Caritas is a school-specific example, and Apex is a fictional second-institution fixture. The template version follows the training record. The current output opens browser print or Save as PDF. Show school visits once, each signed week’s actual remark and date, and a blank or explicit missing state where someone still owes a field. The final institutional submission process follows the school’s rules.
8. **Someone changes centre or loses access.** Keep the original placement and saved work while the transfer is pending. A new student-approved code and authorised acceptance establish non-overlapping dated assignments. Preserve earlier work and signers. Supervisor revocation closes affected future access and routes unresolved reviews to authorised handover. An unpaid institution loses operational academic access while student and assigned-supervisor work continues and authorised billing, recovery and revocation stay available.

## Current screen inventory

The URLs below are Next.js routes. Most dashboard destinations are tabs, panels or dialogs inside those routes. The inventory follows the active route entry points. The student, supervisor and institution replacement components are useful references for additional workflows, and the active routes determine what someone sees today.

### Website, acquisition and account access

| Entry point | Current screens and actions |
| --- | --- |
| `/` | University-focused value proposition, pilot waitlist CTA, how it works and role demo links. |
| `/about`, `/services`, `/products` | Organisation story, training journey, audience-specific product descriptions and app previews. Some copy still describes the earlier student-interest flow. |
| `/waitlist` | University, Training workplace or Both. Contact identity, phone/WhatsApp, conditional organisation and pilot details, consent, success, duplicate, partial duplicate and retry. Where configured it posts to the waitlist API, with a browser-local fallback when the endpoint signals demo mode. A waitlist submission is an expression of interest and a separate step from account creation. |
| `/sign-in` | Email, displayed six-digit demo OTP, existing workspace, same-role organisation chooser, unknown email guidance, institution owner claim, staff/supervisor invitation claim or student roster claim. The invitation path includes expired and revoked states. |
| `/sign-up` | University or Business selection, details and mailbox confirmation, then application pending review. University collects name, official domain/contact and representative. Business collects name, website, declared size, training model, published contact, personal sign-in email, applicant and physical training address. Current business registration confirms the public contact and the personal mailbox separately where they differ. |
| `/brand` | Downloadable SIWIT identity and asset kit, colour, typography and voice reference. |
| `/itf` | Public future workspace placeholder, without account, report submission or data exchange. |

[Public landing](siwes-platform/app/page.tsx) · [Waitlist form](siwes-platform/app/waitlist/waitlist-form.tsx) · [Auth screen](siwes-platform/app/auth-screen.tsx) · [Brand page](siwes-platform/app/brand/page.tsx)

### In-app workspaces

| Entry point | Current screens and actions |
| --- | --- |
| `/student` | Sample student has Overview, Find a training center with map/list and centre details, Connect with supervisor with terms and code states, daily Logbook with attendance, week selection, Work photos, Announcements, Profile and printable logbook. The sample can follow reviews and see waiting/nudge status. Other rostered sign-ins currently open a school-record and notices view. The redesigned student flow should work from a claimed roster record through completion for every eligible student. |
| `/supervisor`, `/workplace` | Supervisor Overview with **Add supervisee**, code entry and consent preview, accepted supervisees, Logbook review, Student assessment, review-message setup/outbox, announcements/profile and mobile Menu. `/workplace?view=owner` and `/workplace?view=staff` enter the business workspace. |
| `/review/[token]` | Phone-friendly demo review link. Lists assigned pending weeks, entries and attendance, allows remark and signature or a return reason, and gives invalid/expired and completion feedback. WhatsApp/SMS links, reminder jobs and delivery status are simulated in the browser. Treat live cross-device delivery as a product dependency. |
| `/institution` | Shared institution Overview, Add student information, Staff access, Announcements, Students, simulated Billing, Profile and mobile Menu. **Training progress** links to the student record, with **In progress** or the completed report. `?view=owner` and `?view=staff` use the same route component. The expanded `institution-dashboard.tsx` is a separate reference for scoped academic review, roster corrections, visits, template management and ownership. |
| `/business` | Business overview and verification status, approved training sites, named **Invite supervisor** flow, pending/revoked invitations, Staff & supervisors with scoped removal, and Activity log. The optional Advanced administration toggle exposes Locations & teams, Manager delegation, Handover queue, Business units and Ownership & operations. |
| `/admin` | Verification queue with approve, return and reject, Waitlist with lead status, Organisation directory with Add Institution, suspension/restoration and Record Team Payment, University templates with preview/publish/assign, Activity log, and Support & system with invitation recovery. These workflows use demo state, and the Waitlist tab reads locally saved leads. |

[Role dashboards and tabs](siwes-platform/app/dashboard.tsx) · [Student route](siwes-platform/app/student/page.tsx) · [Workplace route](siwes-platform/app/workplace/page.tsx) · [Institution route](siwes-platform/app/institution/page.tsx) · [Alternate institution dashboard](siwes-platform/components/institution-dashboard.tsx) · [Business dashboard](siwes-platform/components/business-dashboard.tsx) · [Admin console](siwes-platform/app/admin/page.tsx)

## Known gaps between the demo and the intended product

| Area | What to account for in the redesign |
| --- | --- |
| Identity and organisation data | Sign-in, registration, owner claims, invitations and roster claims demonstrate browser state. Direct sample previews and a demo identity switch exist. Newly onboarded schools reach the shared sample dashboard, and most claimed student records have a limited view. A full design needs per-organisation and per-student records, scoped staff views and restricted states. |
| Placement and attendance | The pilot contract allows dated drafts during pending linking. The mounted demo gates draft saving by work date and placement. The shared supervisor dashboard has unmounted individual confirm/dispute controls. The simulated review link has week-level present/absent controls. Design the intended review and recovery states and label their implementation dependencies. |
| Readiness and document scope | Demo completion uses a lighter gate than formal school readiness. Make completion criteria and their owner visible. The Caritas renderer gives supervisors an assessment-only view, while the Standard and Apex demo renderers expose compiled pages and print controls. Design assessment-only supervisor access. Use sourced values for print and independent SIWIT wording, including in the Standard template. |
| Waitlist and billing | Public waitlist submission can use a configured endpoint, while the demo admin inbox reads local leads. School Billing simulates its own 365-day state separately from admin’s recorded demo payment. A live design needs the admin and institution to see the same payment outcome and entitlement. |
| Future work | Private cross-device evidence and exports, live OTPs and reminders, verified payment, and the full server-backed placement/linking workflow need integration and end-to-end verification. Keep advanced enterprise delegation, Prembly CAC lookups, AI summaries, downloadable PowerPoint and official ITF exchange distinct from pilot capabilities. PDF-style browser printing is available in the demo. |

## Technical orientation for the next agent

- The app lives in `siwes-platform/`. Next.js App Router, React, TypeScript and CSS provide the web UI. Public and authenticated layouts currently have different shells. Workspaces include a shared learner/institution dashboard and a management shell for Business and Admin. [Package scripts and dependencies](siwes-platform/package.json) · [Root layout](siwes-platform/app/layout.tsx) · [Shared dashboard](siwes-platform/app/dashboard.tsx) · [Management shell](siwes-platform/components/management-shell.tsx)
- Domain state is split among demo identity and account contracts, supervision and review links, and a shared training record. Start with the existing state transitions when writing requirements or screen acceptance. The account contract and small-business flow settle conflicts with older plans. [Account engine](siwes-platform/lib/account-contract.ts) · [Supervision](siwes-platform/lib/supervision.ts) · [Training state](siwes-platform/lib/demo.ts) · [Review links](siwes-platform/lib/review-links.ts)
- Treat this checkout as a moving backend baseline. The server code includes Supabase-backed paths, a PostgreSQL adapter using `DATABASE_URL` and OPay test scaffolding. The demo uses local data for most operational screens. The business brief proposes a production stack, and the deployed provider configuration was outside this review. [Server authorisation](siwes-platform/lib/server.ts) · [OPay scaffold](siwes-platform/BILLING.md)
- Logbook outputs are a separate document surface. The registry and React renderers cover Standard, Caritas and the fictional Apex example. Design for pinned template versions, preview, required fields, institution authorisation, accessible print and historical reproducibility. Keep signed snapshots and dates stable through migration. [Template rules](siwes-platform-logbook-templates.md) · [Document dispatcher](siwes-platform/app/logbook-document.tsx) · [Template registry](siwes-platform/lib/template-registry.ts)
- To start the local demo, run `npm run dev` from `siwes-platform/` and use the demo personas offered by `/sign-in`. Try the sample student, named business owner, site supervisor, school owner or reviewer and platform admin. Use fictional data for prototypes and example documents. [Demo personas](siwes-platform/lib/demo-auth.ts)

This inventory was verified against the route files and supporting code. On this working-tree snapshot, `npm run typecheck -- --incremental false` reported missing `pg` declarations and resulting implicit types. `npm test` passed 203 tests in 12 suites, with three suites failing to load because the database adapter’s `server-only` import could not resolve in Vitest. Live provider and browser journeys were outside this verification.

## Redesign agent brief

> Redesign the SIWIT pages and flows below. Use the project overview for context on who uses each page, what they do there and how they reach the next step. Choose the layout, visual direction and navigation for the redesign.

### Pages and flows to redesign

| Area | Pages and flows |
| --- | --- |
| Public | Home, About, Services, Products, Pilot waitlist, Brand kit and ITF preview. |
| Account access | Sign-in, email verification, organisation chooser, University/Business registration and application status, owner claim, staff/supervisor invitation claim and student roster claim. |
| Student | Home, training centre search and details, placement consent and supervision code, placement status and transfer, daily logbook and attendance, work photos, school notices, completion, report preview/export and profile. |
| Workplace supervisor | Home and review queue, add supervisee and consent preview, supervisee records, attendance and weekly review, final assessment, review link, review-message settings, workplace access, announcements and profile. |
| Institution | Home and training progress, roster and student records, academic review, visits, reports, announcements, staff access, template management, billing and profile. |
| Business | Overview, training sites, supervisor invitations, staff access, handover and activity. Advanced administration includes business units, delegation and ownership. |
| Platform admin | Verification queue and case review, waitlist, organisation and site records, assisted university onboarding, payments, university templates, activity and support. |

### Source priority

Use the [account and access contract](siwit-account-access-contract.md) for roles, scope and enforcement, the [small-business supervision flow](siwit-small-business-supervision-flow.md) for the pilot relationship, and the [template contract](siwes-platform-logbook-templates.md) for documents. Use route files for mounted demo behaviour. The [project and business brief](SIWIT-project-business-brief.md), [assisted onboarding proposal](siwit-supervisor-adding-plan.md), [Prembly plan](siwit-prembly-kyb-backend-plan.md) and [demo walkthrough](siwit-portal-walkthrough-script.md) provide strategy, planned expansion and presentation context.
