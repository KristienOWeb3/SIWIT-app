# SIWIT — Figma redesign screen inventory

Prepared 20 October 2026 from the current app source and project documentation.

This is a redesign checklist, not a claim that each item has its own URL. Tabs, forms, inline panels, dialogs, and materially different workflow states are named separately so you can choose how to arrange them in Figma. Repeated list rows and repeated training weeks do not require separate designs.

Status key: **Current** = connected to a current route, including browser-demo functionality; **Preview** = placeholder or simulated feature; **Unmounted** = component exists but is not used by current routes; **Proposed** = documented future work, not a current screen.

## 01 — Route map

There are **14 page routes**. `/workplace` and `/supervisor` use the same supervisor dashboard.

| Route | Screen family | Status |
| --- | --- | --- |
| `/` | Public homepage | Current |
| `/about` | About SIWIT | Current |
| `/services` | Services / how it works | Current |
| `/products` | Products / role dashboard directory | Current |
| `/brand` | Brand kit and downloads | Current |
| `/itf` | Future ITF destination | Preview |
| `/sign-in` | Sign-in, account activation, workspace selection | Current demo |
| `/sign-up` | Institution and business registration | Current demo |
| `/student` | Student dashboard | Current demo |
| `/institution` | Institution dashboard | Current demo |
| `/workplace` | Workplace supervisor dashboard | Current demo |
| `/supervisor` | Same supervisor dashboard | Alias |
| `/business` | Business owner / management dashboard | Current demo |
| `/admin` | Platform administration | Current demo |

API routes are not user-facing pages. Query parameters selecting a view do not create another page route.

## 02 — Public website

- [ ] PUB-01 Homepage: introduction, role entry points, process overview, calls to action.
- [ ] PUB-02 About page.
- [ ] PUB-03 Services / how it works page.
- [ ] PUB-04 Products / dashboard directory page.
- [ ] PUB-05 Brand kit page: logos, colours, typography, voice, asset downloads. These are sections of one page.
- [ ] PUB-06 ITF preview / coming-later page. No functioning ITF account or dashboard exists.

## 03 — Sign-in, registration and activation

- [ ] AUTH-01 Email sign-in.
- [ ] AUTH-02 Email OTP entry and verification.
- [ ] AUTH-03 Multiple-workspace chooser: role, organisation, and scope.
- [ ] AUTH-04 Unknown-email guidance: contact school/employer, retry email, or register an organisation.
- [ ] AUTH-05 Staff / supervisor invitation review and acceptance: organisation, inviter, role, scope, full name.
- [ ] AUTH-06 Expired-invitation state and recovery guidance.
- [ ] AUTH-07 Revoked-invitation state and recovery guidance.
- [ ] AUTH-08 Rostered-student activation: review school-provided particulars and claim account.
- [ ] AUTH-09 Institution-owner activation: review designated administrator and claim ownership.
- [ ] AUTH-10 Organisation-type choice: Institution or Business. Currently embedded in registration.
- [ ] AUTH-11 Institution registration form.
- [ ] AUTH-12 Business registration form: size, training model, personal supervision choice, business details, training address, representative, business and personal emails.
- [ ] AUTH-13 Institution contact-email verification.
- [ ] AUTH-14 Business contact-email verification.
- [ ] AUTH-15 Business representative's personal-email verification, when different from the business email.
- [ ] AUTH-16 Application submitted / pending verification, with owner-dashboard action. Institution and business variants.
- [ ] AUTH-17 Invalid email, incorrect code, missing required fields, activation failure, and unavailable-access feedback variants.

Sign-in uses email OTP. There is no current password-entry or forgot-password page. Students and staff join through rosters/invitations rather than public self-registration.

## 04 — Student

Main destinations: Dashboard, Find workplace / My training center, Logbook & attendance, Report & presentation, School notices, and Profile.

- [ ] STU-01 Dashboard / home: training status, supervisor connection, daily work, report shortcuts.
- [ ] STU-02 Dashboard state variants: no placement, code awaiting acceptance, scheduled future placement, active training, training ended, completed.
- [ ] STU-03 Find workplace: search, state filter, course relevance, verified workplace cards, supervisor availability, no-results state.
- [ ] STU-04 Workplace/site detail and named-supervisor selection, currently within discovery/connection panels.
- [ ] STU-05 Connect with supervisor form: site/address preview, start/end dates, agreed workdays, consent.
- [ ] STU-06 Generated supervision code: copy, expiry, waiting state, replace/cancel, acceptance/decline feedback.
- [ ] STU-07 My training center: confirmed workplace, site, address, supervisor, dates, schedule and any next scheduled placement.
- [ ] STU-08 Change training center: old placement's last day, written school-permission acknowledgement, new supervisor/site/dates/schedule, fresh code.
- [ ] STU-09 Logbook & attendance overview: attendance totals and dated record list.
- [ ] STU-10 New daily entry: date, work description, optional skills/tools, character counter/preview, save draft, submit work and attendance together.
- [ ] STU-11 Edit draft / returned entry: supervisor feedback, correction and resubmission.
- [ ] STU-12 Entry-state variants: empty, unavailable before training, draft, submitted, approved/locked, needs changes.
- [ ] STU-13 Attendance-state variants: not submitted, pending, confirmed, disputed; resubmit disputed attendance.
- [ ] STU-14 Work photos: date selection, upload, weekly missing-photo status, gallery, remove, duplicate/validation feedback.
- [ ] STU-15 School notices: feed, empty feed, unread badge, completed-logbook callout.
- [ ] STU-16 Report & presentation before completion: approved weeks, missing evidence, eligibility restrictions.
- [ ] STU-17 Confirm completion: request code, enter code, error/blocked state, confirmed completion.
- [ ] STU-18 Completed report/logbook: ready state, document preview, print/save PDF.
- [ ] STU-19 Presentation information panel: prospective deck contents and source-material counts. Current app has no PowerPoint generator, slide editor or actual `.pptx` download.
- [ ] STU-20 Student signature dialog: blank, drawing, clear, save/update, close.
- [ ] STU-21 Profile: passport image, upload/remove, account details, course/matric.
- [ ] STU-22 Previous training-center history and arrange-new-connection action, currently on Profile.
- [ ] STU-23 Additional roster-student account preview: school record, notices and sample-journey/change-account links. This is a distinct current screen for a roster student other than the interactive sample student.
- [ ] STU-24 Loading/account preparation state.

## 05 — Workplace supervisor

`/workplace` and `/supervisor` show the same screen family. Main destinations: Dashboard, Add supervisee, Workplace access, My students, Review work & attendance, Student assessment; Profile and mobile Menu are additional destinations.

- [ ] SUP-01 Dashboard: supervisor/site identity, authority, supervisees, pending reviews, Add supervisee shortcut.
- [ ] SUP-02 Add supervisee: supervision-code input and authorised-site information.
- [ ] SUP-03 Code checking and validation-error states: unavailable/invalid/expired code or insufficient authority, as applicable.
- [ ] SUP-04 Consent preview: student, school/course, site/address, dates/workdays, named supervisor.
- [ ] SUP-05 Accept and add supervisee / decline results. No second unchanged-terms approval screen follows acceptance.
- [ ] SUP-06 Workplace access: identity, personal email, permitted sites, verification status, business-account/sign-in link.
- [ ] SUP-07 My students list and no-supervisees state.
- [ ] SUP-08 Student detail: identity/course/matric, school, workplace, location, placement status and activity totals.
- [ ] SUP-09 Submitted-entry review queue and queue-clear state.
- [ ] SUP-10 Entry review with feedback: approve / return for changes.
- [ ] SUP-11 Weekly remark/sign-off: incomplete-week waiting state, remark form, signature preview, completed history.
- [ ] SUP-12 Weekly signature dialog; repair/sign older incomplete signature record where allowed.
- [ ] SUP-13 Student assessment: supervisor identity, overall attendance comment, scheduled days, end-of-programme ratings and signature; no-work state.
- [ ] SUP-14 Assessment signature dialog.
- [ ] SUP-15 Profile: business logo, personal supervisor photo, presentation-photo consent, account details.
- [ ] SUP-16 Mobile Menu and shared demo guide/role-switcher references.

**Reachability gap:** the attendance-confirm/dispute panel is defined as `attendanceReview` in `app/dashboard.tsx` but is never mounted. Include it in the intended redesign flow under the unmounted/gap appendix, rather than counting it as a current working screen.

## 06 — Institution and business management

### Institution

The active `/institution` route uses the shared dashboard. Main destinations: Dashboard, Add student information, Staff access, Announcements, Students, Billing.

- [ ] INS-01 Institution Dashboard: roster totals, actions, progress/completion summary.
- [ ] INS-02 Add student information: email, matric/registration number, department, validation/success.
- [ ] INS-03 Current IT-year student roster, currently beside the add-student form.
- [ ] INS-04 Staff access: add staff name/email, active/revoked members, revoke action and permission variants.
- [ ] INS-05 Compose school announcement: author, title, body, post result.
- [ ] INS-06 Announcement history and empty state.
- [ ] INS-07 Students / progress list: student identity, department, workplace, in-progress versus completed actions.
- [ ] INS-08 Completed student's read-only logbook viewer, back-to-students and print/save PDF.
- [ ] INS-09 Billing: annual access preview, simulated payment and inactive/active entitlement with dates.
- [ ] INS-10 Profile: institution logo upload/remove and account details.
- [ ] INS-11 Mobile Menu and shared demo guide/role-switcher references.

The current route does not mount a visit-entry form, template-management page, academic-review form, ownership-transfer form or identity-correction dialog. Those capabilities exist in the separate unmounted institution component below.

### Business owner / management

Four default tabs: Business overview, Invite supervisor, Staff & supervisors, Activity log. Five additional tabs appear when advanced administration is enabled.

- [ ] BIZ-01 Business overview: profile, training sites, pending/verified restrictions, supervision setup.
- [ ] BIZ-02 Enable personal supervision / open own supervisor workspace.
- [ ] BIZ-03 Invite supervisor: name, personal email, training site.
- [ ] BIZ-04 Supervisor invitations: pending/expired/revoked status, revoke and sign-in handoff.
- [ ] BIZ-05 Staff & supervisors: members, roles, units, supervisor grants, scope variants.
- [ ] BIZ-06 Grant supervisor permission and result feedback.
- [ ] BIZ-07 Revoke supervisor role dialog: impact, reason, confirmation.
- [ ] BIZ-08 Remove member from unit dialog: impact, reason, confirmation.
- [ ] BIZ-09 Remove member from organisation dialog: impact, reason, ownership restriction.
- [ ] BIZ-10 Activity log and empty state.
- [ ] BIZ-11 Advanced-administration hidden/shown navigation state.
- [ ] BIZ-12 Locations & teams: hierarchy, selected-unit scope/filter, workload, attention queues, unit paths.
- [ ] BIZ-13 Manager delegation: recipient, manager level, target unit; allowed and out-of-scope states.
- [ ] BIZ-14 Handover queue: pending/resolved tasks.
- [ ] BIZ-15 Handover resolution: reassignment / evidence-based approval / rejection, notes, result.
- [ ] BIZ-16 Business units: add unit, type, parent, address.
- [ ] BIZ-17 Move/reparent unit: impact check and cycle/scope errors.
- [ ] BIZ-18 Ownership & operations: aggregate metrics and approved physical sites.
- [ ] BIZ-19 Transfer ownership: recipient, retain previous owner as staff, explicit confirmation.
- [ ] BIZ-20 Role/scope variants: owner, district/location/branch manager, operations staff, small-business director. These are permission variants, not separate products.
- [ ] BIZ-21 Shared management shell/mobile menu, loading and notices; demo persona/denial controls kept separately.

## 07 — Platform administration

The five main destinations are Verification queue, Organization directory, University templates, Activity log, and Support & system.

- [ ] ADM-01 Verification queue: all / business / institution filters, empty and selected-record states.
- [ ] ADM-02 Business verification detail: organisation, registration evidence, representative authority, site/address, training activities.
- [ ] ADM-03 Institution verification detail: official contact/domain, corroborated authority, designated owner and ownership-claim status, payment/access status.
- [ ] ADM-04 Approve organisation form: evidence notes and decision reason.
- [ ] ADM-05 Return application for clarification form.
- [ ] ADM-06 Reject application form.
- [ ] ADM-07 Organisation directory: search, type/status filters, organisation summaries.
- [ ] ADM-08 Duplicate scan results: no matches / potential collisions, flag and clear-flag actions.
- [ ] ADM-09 Business publish / unpublish result and blocked-publication state.
- [ ] ADM-10 Add institution dialog: official school details, intended owner, corroborated evidence.
- [ ] ADM-11 Suspend organisation dialog: reason, impact, confirm/cancel.
- [ ] ADM-12 Restore organisation dialog: reason, confirm/cancel.
- [ ] ADM-13 Record team payment dialog: amount, method, received date, receipt/reference, notes.
- [ ] ADM-14 Payment history and institution entitlement summary, embedded in organisation review.
- [ ] ADM-15 University templates overview: institution selector, assigned format, template counts.
- [ ] ADM-16 Attach blank reference scan form. Current demo records file metadata.
- [ ] ADM-17 Connect a registered renderer to a draft template form.
- [ ] ADM-18 Template catalogue: readiness, approval and publication statuses; approve, publish, assign, retire actions.
- [ ] ADM-19 Template preview dialog with sample document.
- [ ] ADM-20 In-progress student template-migration list.
- [ ] ADM-21 Migrate student template dialog: target version, reason, eligibility and completed-record restriction.
- [ ] ADM-22 Activity / audit log: search, action filters, actor, event, time, details.
- [ ] ADM-23 Invitation recovery list and reissue-code result.
- [ ] ADM-24 Exceptional scoped support-access form: scope, user, ticket/reason.
- [ ] ADM-25 Active support-session records.
- [ ] ADM-26 Platform system-status panel.
- [ ] ADM-27 ITF integration-status panel, explicitly a preview.

## 08 — Printable logbooks and documents

Design these as document layouts, separately from dashboard screens. They are rendered inside report/preview screens and printed. Weekly and attendance content repeats according to recorded training dates. The app contains three template families; active students use their resolved/pinned family, and admin previews can expose other registered formats.

### Caritas family

- [ ] DOC-C01 Cover.
- [ ] DOC-C02 Title page.
- [ ] DOC-C03 Logbook instructions.
- [ ] DOC-C04 Student particulars and passport photo.
- [ ] DOC-C05 Organisation profile, jobs and employee breakdown.
- [ ] DOC-C06 Organisation chart.
- [ ] DOC-C07 Attendance register.
- [ ] DOC-C08 Industrial-training assessment sheet.
- [ ] DOC-C09 Weekly progress chart, repeated per worked week.
- [ ] DOC-C10 Weekly sketches / diagrams / graphs, repeated per worked week.
- [ ] DOC-C11 Extra sketches / overflow diagrams.
- [ ] DOC-C12 Institution-supervisor visit report: first, second and third visit pages.
- [ ] DOC-C13 ITF officials' comments / physical endorsement page.
- [ ] DOC-C14 ITF area-office directory: three printed pages/layouts in the existing renderer. This is distinct from the proposed interactive office map.

### SIWIT Standard family

- [ ] DOC-S01 Cover.
- [ ] DOC-S02 Student and workplace particulars.
- [ ] DOC-S03 Attendance register.
- [ ] DOC-S04 Weekly progress, evidence and signatures, repeated per week.
- [ ] DOC-S05 Five-point assessment rubric.
- [ ] DOC-S06 Institution visits and ITF endorsement.

### Apex family

- [ ] DOC-A01 Cover.
- [ ] DOC-A02 Onboarding / practicum environment.
- [ ] DOC-A03 Biweekly sprint overview and milestones.
- [ ] DOC-A04 Weekly logs and technical artifacts.
- [ ] DOC-A05 Letter-grade assessment rubric.
- [ ] DOC-A06 Departmental coordinator review/sign-off.

Include student-signature, supervisor-assessment/signature and read-only/export variants where the renderer exposes them. Institution-editable fields exist in some renderers, but the current completed-report viewer is read-only.

## 09 — Shared layouts, components and state frames

These are reusable frames/variants across the relevant roles, not extra URL pages. Some production states below are coverage recommendations rather than implemented screens.

- [ ] SH-01 Desktop dashboard shell with expanded and collapsed sidebar.
- [ ] SH-02 Mobile dashboard shell and role-specific bottom navigation.
- [ ] SH-03 Mobile Menu page for roles whose destinations exceed the bottom shortcuts.
- [ ] SH-04 Profile/avatar entry, notices badge, current organisation/role identity.
- [ ] SH-05 Lists/tables/cards: default, filtered, selected, no results, empty first-use.
- [ ] SH-06 Forms: untouched, filled, validation error, disabled, submitting, success, failure.
- [ ] SH-07 Dialog layout: desktop and mobile; confirmation and cancel states.
- [ ] SH-08 Status notices: saved, submitted, approved, returned, declined, blocked, expired.
- [ ] SH-09 Signature canvas: blank, drawn, cleared, saved/locked.
- [ ] SH-10 Image uploader: initial, preview, invalid type/size, duplicate/rejected, remove action.
- [ ] SH-11 Date, schedule/workday, search/filter and select controls.
- [ ] SH-12 Loading, network failure/retry, offline, session expired and access denied. Design for the live product; coverage varies in this browser demo.
- [ ] SH-13 Not-found screen. No custom app-specific 404 design currently exists.
- [ ] SH-14 Printable document wrapper and export-ready state. Browser/OS print dialogs are external UI.
- [ ] SH-15 Demo-only guide, role switchers, sample email/code helpers, reset controls. Keep these in a separate Figma demo area if retaining the prototype.

Make mobile and desktop variants for each primary screen. Verify narrow mobile, standard mobile, tablet and desktop layouts; the project calls out 320px and 390px mobile widths. Use component variants for small feedback changes; give major task/state changes their own frames.

## 10 — Unmounted components and current flow gaps

These files exist but are not imported by the active page routes. They are reference material for redesign decisions, not extra current pages. Some overlap the active dashboard; avoid designing duplicate destinations by accident.

### Unmounted institution component

`siwes-platform/components/institution-dashboard.tsx` contains:

- [ ] LEG-I01 Institution oversight.
- [ ] LEG-I02 Departments and academic sessions.
- [ ] LEG-I03 Staff roles and pending invitations.
- [ ] LEG-I04 Student roster provisioning.
- [ ] LEG-I05 Student identity-correction dialog.
- [ ] LEG-I06 Academic progress/review, including locked-entitlement state.
- [ ] LEG-I07 Supervisory visit list and visit-entry form.
- [ ] LEG-I08 Announcements.
- [ ] LEG-I09 Template library, draft/reference scan, preview, publication and default assignment.
- [ ] LEG-I10 Billing and renewal.
- [ ] LEG-I11 Ownership transfer.

### Unmounted student component

`siwes-platform/components/student-dashboard.tsx` contains Dashboard, Workplace, Logbook and Reports capsules, plus:

- [ ] LEG-S01 Profile/photo-URL drawer.
- [ ] LEG-S02 School-notices drawer.
- [ ] LEG-S03 Workplace request / terms acceptance.
- [ ] LEG-S04 Entry revision proposal and photo gallery.
- [ ] LEG-S05 Completion-code box and institutional-review panels.
- [ ] LEG-S06 Deck outline and always-visible template preview.

### Unmounted supervisor component / attendance gap

`siwes-platform/components/supervisor-dashboard.tsx` contains:

- [ ] LEG-W01 Weekly review/signing queue.
- [ ] LEG-W02 Attendance confirm/dispute controls; also defined but not rendered in the active shared dashboard.
- [ ] LEG-W03 Entry approve/return controls.
- [ ] LEG-W04 Assigned students grouped across schools.
- [ ] LEG-W05 Incident report/history. This is excluded from the current pilot.
- [ ] LEG-W06 Assessment questions and mentor photo/presentation consent.

## 11 — Proposed future flows, separate from the current-screen inventory

These are documented possibilities and backend-dependent work. Do not treat them as existing app pages or approved scope merely because they appear here.

- [ ] FUT-01 Student-assisted workplace onboarding request: workplace name/location and contact person.
- [ ] FUT-02 Student onboarding-request tracker: received → contacted → verifying → ready to link.
- [ ] FUT-03 Admin placement-desk queue: age, owner, next action, follow-up.
- [ ] FUT-04 Assisted business verification case: evidence tier, registry result, contact/site/authority checks, request more evidence, decision.
- [ ] FUT-05 Supervisor-activation waiting state and follow-up.
- [ ] FUT-06 Overdue-review follow-up queue, reminders and escalation record.
- [ ] FUT-07 Supervisor-change request and assisted handover tracking.
- [ ] FUT-08 Paper evidence upload/review: provenance, original signer, verification result.
- [ ] FUT-09 Printable supervisor quick-start sheet; QR-code linking is a later option.
- [ ] FUT-10 ITF area-office map/list, office detail and directions. Separate from training workplaces and the ITF preview page.
- [ ] FUT-11 Genuine payment checkout and outcome states: bank-transfer instructions, pending verification, success, failed/expired, retry, renewal.
- [ ] FUT-12 Evidence review and student explanation/appeal; flags and human decisions.
- [ ] FUT-13 AI-assisted final-report preparation, review/edit, generation error/retry and export.
- [ ] FUT-14 Presentation generation, progress, preview, failure/retry and actual PowerPoint download.
- [ ] FUT-15 Contact/support, privacy and terms pages if included in the launch website; these have no current routes.
- [ ] FUT-16 Phone OTP, reminder preferences and fresh authentication before signing, only if the later proposal is adopted.

No implemented full ITF portal exists. A separate Student Requests/intake queue, routine school approval of workplace choice, Incidents page, and standalone institution Logbooks/Final Reports destinations are excluded from the current pilot. Institution reports are reached through the student's progress record.

## 12 — Suggested Figma file organisation

1. Foundations and reusable components.
2. Public website.
3. Authentication and activation.
4. Student.
5. Workplace supervisor.
6. Institution.
7. Business management.
8. Platform administration.
9. Print documents and template families.
10. Shared states and responsive variants.
11. Proposed future flows.
12. Demo-only and unmounted references.

Use the checklist IDs in frame names, e.g. `STU-01 / Dashboard / Mobile`. Draw user-flow connectors between task screens; keep component states beside their owning screen.

## 13 — End-to-end flows to connect in Figma

1. **Returning user:** email → OTP → workspace chooser when needed → role dashboard.
2. **New student:** institution roster → student's email/OTP → claim school record → Student Dashboard.
3. **New organisation:** choose institution/business → details → contact-email OTP → personal-email OTP where required → pending application → owner space → admin verification result.
4. **School-owner activation:** admin adds institution and designated owner → owner signs in → claims institution → institution workspace.
5. **Supervisor authority:** business overview → enable personal supervision OR invite named supervisor/site → invitation acceptance → Workplace access.
6. **Placement:** student discovers workplace → chooses named supervisor/site → dates/workdays/consent → generates code → supervisor checks code → preview → accept/decline → scheduled/active placement.
7. **Daily work:** new entry → save draft → submit work + attendance → supervisor approves/returns → student corrects/resubmits. Add the attendance confirm/dispute gap as a design decision.
8. **Weekly evidence/sign-off:** work-photo upload → weekly requirements satisfied → supervisor remark → drawn signature → locked weekly record.
9. **Completion/report:** evidence + approved weeks → completion eligibility → completion code → completed logbook → student signature → print/save PDF → institution student list → completed report download.
10. **Center change:** Profile → arrange new connection → workplace/supervisor/site → permission/old last day/new schedule → replacement consent code → acceptance → preserved previous-center history.
11. **School communications:** announcement form → post → student unread badge → notices feed.
12. **School staff:** Staff access → add staff → staff sign-in → active access → revoke → revoked state.
13. **Business continuity:** staff list → audited removal/revocation → handover task → resolution → activity log.
14. **Business governance:** locations/teams → scoped delegation or unit move/add → ownership-transfer confirmation → activity log.
15. **Admin verification:** application queue → business/institution detail → evidence/reason → approve, return or reject → directory/status; suspension/restoration branch.
16. **Template lifecycle:** choose institution → reference scan → draft renderer connection → preview → approval/publication → assignment → eligible in-progress migration. Completed records retain their version.

Suggested design sequence: shared components → authentication → student → supervisor → institution → business → admin → public pages → printable documents → future work. This is sequencing advice; all current screen families above remain in scope for your redesign inventory.

## Source and verification notes

Verified by inspecting the route files, their imported dashboard components, state-based navigation and conditional views, printable renderers, README and current planning documents. This is a source inventory, not a live usability test. No app code was changed, and build/tests are not needed for this document-only deliverable.

Primary sources, relative to the repository root:

- `siwes-platform/app/**/page.tsx` — complete route inventory and actual component wiring.
- `siwes-platform/app/auth-screen.tsx` — authentication, invitation and registration steps.
- `siwes-platform/app/dashboard.tsx` — active student, institution and supervisor views.
- `siwes-platform/components/business-dashboard.tsx` — active business management.
- `siwes-platform/app/admin/page.tsx` — active administration and dialogs.
- `siwes-platform/app/logbook-document.tsx`, `siwes-platform/components/templates/*` — printable formats.
- `README.md`, `siwes-platform-product-plan.md`, `siwit-small-business-supervision-flow.md` — current delivery boundaries.
- `siwit-supervisor-adding-plan.md`, `siwit-prembly-kyb-backend-plan.md` — proposed assisted onboarding and future verification work.

Remaining limitation: final Figma frame count depends on which inline panels you split into screens and which proposed/unmounted capabilities you choose to retain.
