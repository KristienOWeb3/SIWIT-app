# Implementation prompt: SIWIT schools, students and platform admins

Implement the following flow in the existing SIWIT application. Complete the working implementation and verification, not just a plan or mockup. Follow the workspace instructions, preserve unrelated work, reuse established components and permissions, and avoid new dependencies unless explicitly authorised.

## Scope and product outcome

Schools approach the SIWIT team to obtain digital logbooks. Platform admins can add schools. Schools pay either through the platform or directly to the SIWIT team. Confirmed payment activates school access. Schools then add students by email with their names, registration numbers and academic details, and invite school staff to conduct institutional reviews.

Implement platform-admin, institution-owner/staff and student flows in this phase. Industry/business and workplace-supervisor onboarding will be discussed separately. Preserve those existing flows and run regression checks, but do not redesign them or introduce a replacement placement process.

Read `siwit-institution-onboarding-review.md`, `siwit-account-access-contract.md` and `SIWIT-project-business-brief.md`, then inspect current code. The requirements in this prompt override older conflicting student-profile instructions. In particular, school-provided student names and registration numbers belong to the school and cannot be changed by students.

## 1. Platform admin adds an institution

- Provide Add institution with school name, official contact information and the intended school administrator's name/email.
- Record the creating platform admin separately from the school owner. Invite the intended owner to verify their email and claim that institution; do not require duplicate school registration.
- Retain authority verification, reusing participation/appointment evidence the SIWIT team already collected. A payment alone must not approve an organisation or establish ownership.
- Show institution verification, owner activation and payment/access status separately, with clear next actions.
- Detect likely duplicate schools without preventing multiple legitimate memberships for a person. If public school registration remains, make it converge on the same lifecycle.

## 2. Support both payment routes

- Platform payment: reuse the existing OPay integration. Activate access only after authoritative server-side confirmation of the matching payment; a browser redirect or client-provided success value is insufficient.
- Team payment: provide Record team payment / Mark as paid for authorised platform admins. Record institution, amount/currency, payment method, received date, receipt/reference, recording admin, recorded time and access period. School users cannot mark themselves paid.
- Both routes update one authoritative institution entitlement. Preserve payment history and audit corrections. Make repeated submissions and concurrent callbacks safe so the same payment cannot grant access twice.
- Retain the existing 365-day access model unless a newer explicit requirement supersedes it. Preserve remaining paid time on early renewal; do not invent pricing or per-student charges. Use existing configured pricing.
- Evaluate actual expiry dates and missing entitlements consistently in the UI and server. Pending/failed payments do not activate access.
- Preserve the existing continuity policy: already-authorised students and workplace supervisors continue their core work after school entitlement lapse; school billing/recovery/revocation remains available while academic access and new activations/grants wait for renewal.

## 3. Schools add students and control their identity details

- Institution owners and authorised roster staff can add students using full name, email, registration/matriculation number, department/course and academic session.
- Require the school to supply the student's name and registration number for new records. Validate and normalise inputs, and enforce institution/session-appropriate duplicate rules. Use stable record IDs rather than an email alone to identify a record.
- The student signs in with the rostered email, verifies it and claims only the intended school record. Claims must be atomic, safe to retry and unambiguous for an email used across multiple memberships.
- **Students cannot create, overwrite or change the school-controlled full name or registration number through activation, profile editing, API requests, auth metadata, imports or another role they hold.** Render these fields as read-only with “Provided by your institution. Contact your school for corrections.” Reject unauthorised write attempts on the server and at applicable database boundaries; disabled inputs alone are insufficient.
- Only authorised school owners/roster staff within that institution and scope can correct these fields. Reviewer status alone grants no identity-edit permission. Prevent a student who also holds a staff role from changing their own school-controlled identity.
- Record each school correction with actor, time, reason and old/new values. Update current profile and future logbook output consistently, while preserving the identity snapshot and attribution of previously signed records.
- A student may edit permitted personal fields such as a photo through a separate, explicitly allowlisted update path. Missing legacy identity details must be completed by the school, without fabricated defaults or letting the student fill school-owned fields.
- Protect roster email corrections: invalidate earlier pending invitations, verify the corrected address and do not silently transfer a claimed student's records to a different person.

## 4. Schools invite staff for institutional review

- Reuse and finish existing institution staff and reviewer permissions; inspect them rather than building a second role system.
- The school owner can invite named staff by email and assign explicit roles/scopes. Existing delegated access managers can manage only the staff and scopes their grants permit. Keep owner/last-owner and protected-manager safeguards.
- New invitations remain pending until the intended verified email accepts. Handle expiry, revocation, resend and failures. Recheck inviter authority, current scope, institution verification and entitlement at acceptance. Re-inviting a removed person must not restore old grants automatically.
- Reviewers see only permitted students in their school and assigned departments/sessions. Staff administration alone must not grant academic review or roster-edit access.
- Make the existing institutional review actions persist against the selected student, training period and reviewed record version. Save remarks, decision, reviewer and time; results must survive reload and appear in the appropriate school/student views.
- Prevent self-review, cross-school review and actions after permission revocation, including from stale sessions. Preserve historical reviews and signatures when staff are removed.
- Institutional review must remain distinct from workplace attendance confirmation and supervisor signatures. Do not expand this phase into workplace-supervisor implementation.

## 5. Connect accounts, invitations and dashboards

- Derive every dashboard and protected operation from authenticated identity, active membership and explicit scope. Remove production reliance on hardcoded personas, fixed school/student names and fallback demo identities.
- A newly created institution and a newly invited student/staff member must reach their own working dashboard. Multiple memberships require an explicit selection without combining permissions across schools.
- Carry the school-provided identity through student profile, school roster, review screens and logbook output from the same authoritative record.
- Adding a roster record must initiate the intended invitation workflow. Keep roster status, delivery status and claim status separate. Provide retry/resend without duplicate records and visible delivery failures.
- Reconcile browser-local models with the server/schema for this scope. Persist real operations server-side and apply tenant/capability checks to reads, writes, exports and applicable database policies. Do not present a local simulation as a completed live integration.
- Keep demo fixtures explicitly separate. Implement and test integration boundaries with mocks/test fixtures when external services are unavailable, document missing configuration and distinguish verified behaviour from live behaviour that remains untested.

## Known code to inspect

Start with `siwes-platform/lib/account-contract.ts`, `lib/demo-auth.ts`, `lib/server.ts`, `components/institution-dashboard.tsx`, `components/student-dashboard.tsx`, `app/admin/page.tsx`, `app/auth-screen.tsx`, the institution/session/OTP/data/billing API routes, `lib/billing.ts` and `db/schema.sql`.

At review time: the roster has no full-name field; student name/institution include hardcoded values; activation displays an editable registration-number input; institution routing uses fixed personas; `inviteInstitutionStaff` immediately activates memberships; and institutional final approval is local UI state with a fixed student name. Verify current code and address the underlying behaviour rather than only changing labels. The older server model also differs from the newer multi-membership prototype. Adapt shared identity infrastructure carefully without redesigning industry/supervisor flows.

## Verification and completion

Write targeted regression tests around the affected boundaries, then implement and verify these journeys:

1. Admin creates School A; its intended owner claims it once. Another email and a non-admin cannot take over or use admin-only actions.
2. Platform-confirmed and team-recorded payments activate equivalent access. Failed payments, duplicate submissions, concurrent settlement and early renewal behave correctly. A school cannot self-confirm payment.
3. A paid, verified School A adds a named student. The student claims their record and sees the exact school-provided name/registration number after reload and in logbook output.
4. Student attempts to change either protected field fail through every supported write path, including crafted requests. An authorised school correction succeeds with an audit record; a reviewer, another school and the student's own staff role cannot make that correction.
5. School A invites a scoped reviewer. Correct acceptance succeeds; wrong-email, expired, revoked and replayed invitations fail safely. The reviewer can review the correct student and the result persists, but cannot edit identity, access School B, exceed scope or sign as a workplace supervisor.
6. Removing staff immediately blocks further protected actions while preserving past review attribution. Multi-membership selection and same-email roster records never leak across schools.
7. Invitation delivery failure/retry, missing identity on legacy records, missing/expired entitlements, owner activation and corrected emails have clear, safe outcomes.
8. Existing student work and industry/supervisor flows pass regression checks.

Run `npm test`, `npm run typecheck` and `npm run build` from `siwes-platform`, plus any existing lint/static-analysis checks. Inspect available scripts before claiming a check ran. Use browser verification for the new admin, school, student and reviewer journeys, including reload and a narrow viewport. Follow relevant repository UI and framework instructions.

Deliver small, reviewable changes, any required migrations and configuration notes, tests and a concise report of changed files, implemented behaviour, reused/simplified logic, verification results and remaining live-service limitations. Do not claim full completion based only on old tests or simulated success. Do not deploy, charge a real account or send test invitations to real people as part of verification. Leave industry and supervisor redesign for our next discussion.
