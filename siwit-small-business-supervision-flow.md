# SIWIT small-business onboarding and Add supervisee flow

Recorded 30 September 2026; browser-local implementation status updated 1 October 2026. This is the latest product decision for pilot business onboarding and student–supervisor linking. It supersedes the mandatory student-request, separate intake-manager and separate assignment-confirmation paths in older plans. [The account contract](siwit-account-access-contract.md) continues to govern identity, verification, permissions, removal and signing. The revised journey now runs with fictional browser-local records. Requirements below describe the intended live service; section 10 distinguishes implemented demonstrations from remaining backend work.

## 1. Pilot decision

Start with small businesses and skills-training/learning centres introduced through participating schools and their students' existing workplace relationships. A director or owner may be the person who trains and supervises students. One named account can hold Business owner and Workplace supervisor permissions; the person does not need to invite themselves, create another account, appoint extra staff or configure a district hierarchy.

**Student Requests is outside the pilot**, including the institution dashboard. No pilot role needs a mandatory application queue, waitlist, intake manager or separate assignment coordinator. The employer still decides whether to take a student: an authorised supervisor's authenticated **Accept and add supervisee** action records that decision. A student-generated code alone does not create an accepted placement.

Retain optional staff invitation/removal and explicit roles when a business needs them. District/location/branch delegation and large-organisation request/capacity queues remain a later expansion, with the existing permission protections preserved. Organisation size does not automatically turn those features on.

## 2. Start business onboarding with the organisation profile

Ask **What size is your organisation? — Small / Medium / Large**, matching the organisation-size field in the supplied logbook. Record this as the representative's declaration, not an independently verified workforce count or a legal classification. Do not invent numeric size thresholds. Any employee count required by a school's form is a separate factual field.

Then ask:

| Question | Purpose |
| --- | --- |
| What training do you provide? Organisation/workplace internship, skills-training/learning centre, or both | Distinguish a placement in an organisation from structured skills training. Store actual activities and course relevance; the label alone does not establish school eligibility. |
| Do you personally supervise students? Yes / No | Yes offers the same named person an explicit supervisor and accept-and-supervise role after verification. No offers one named supervisor invitation. |
| Where will students train? | Capture the actual training-site name, address and map reference. A single-site business uses one site without a branch-management setup screen. |
| Who represents the business? | Capture the named person's identity, title, business contact email, personal sign-in email and evidence of authority. Director, owner or instructor is a valid title; do not force an invented HR department. |

Collect the business name, website, controlled published business email and relevant training activities for the agreed pilot verification process. Personal sign-in email may be Gmail/Yahoo or an individual work address. Business-mailbox verification is an onboarding step; routine sign-in uses the named person's own email and OTP.

Platform admin independently checks business identity, representative authority and the physical training site once, records evidence and grants approval. Website, domain email, Google listing, organisation size and a student referral alone cannot establish supervisor authority. A director who chooses to supervise explicitly accepts that role as part of onboarding; approval activates the scoped grants together. An invited supervisor authenticates their invited email and accepts their employer-issued grants. Neither route requires a second public Supervisor signup.

Unverified applicants can finish their application and see its status. They cannot redeem supervision codes, access student records or sign. If a legitimate business cannot meet the pilot requirements, show the missing evidence and a support/paper fallback route; do not silently mark it verified.

## 3. School-led business acquisition and the verified registry

Backend update, 19 October 2026: [Prembly](siwit-prembly-kyb-backend-plan.md) is selected for CAC registration checks, Basic by default and Advanced when review requires it. Reuse valid business evidence across student attachments rather than requesting a fresh lookup per student. Admin still confirms representative authority and the actual site. Keep lookup result, admin approval, public listing and vacancies separate. Errors or inconclusive results route to retry/manual review; they do not grant roles or automatically invalidate signed work. Live integration, price and production access remain outstanding.

The school provisions eligible students and can introduce SIWIT to existing placement contacts. Students can share a business-onboarding link with a workplace that has agreed to host them. With the appropriate school's authorisation, SIWIT can prepare onboarding support using its placement contacts and letters. This is the initial business-acquisition route; obtaining an official SIWES API is not a prerequisite.

SIWIT builds its own registry of independently verified businesses, actual training sites and employer-authorised supervisors. Begin with the small group needed for the school pilot. Nationwide directory coverage is not required before the first placements work. Support organisation internships and skills-training centres where their actual training meets the student's course and school's requirements.

A verified, published training site can appear on SIWIT's map. Listing visibility, business verification, course eligibility and availability remain separate states. A marker does not guarantee a vacancy or official ITF/SIWES accreditation. A missing SIWES-directory record is not automatic rejection. A suspended site cannot receive new links, even if an old map card or invitation remains cached.

For a missing business, preserve the student's work as drafts and offer **Invite your workplace to SIWIT**. Platform admin handles the evidence review. The school does not receive a routine workplace-verification task for every student.

## 4. Student consent and the one-time supervision code

Use a **supervision code**, not the student's permanent UID, matriculation number, login OTP or staff-invitation token. A permanent Student ID identifies a record; it is never a password or permission to supervise that person.

Before generating a code, the authenticated student opens a verified training-site/supervisor card, for example from the directory or a workplace-shared profile link/QR. The card identifies the business, actual site and active named supervisor. Public cards do not expose private personal contact details. The workplace-sharing QR selects a profile; it grants no student access.

The student reviews the business, location, supervisor, agreed start/end dates and schedule, then explicitly selects **Generate supervision code**. Suggested consent wording:

> I agree to be supervised by [Supervisor name] at [Business name], [Training site/address], for [Training period]. Share this one-time code with that supervisor. They must accept you before the placement is confirmed.

Bind the code to that student, school/roster eligibility, verified business, exact training site, named supervisor and agreed terms/version. Generating it records the student's consent to those terms; it does not appoint an unauthorised person. A supervisor from another site or another named account cannot redeem it. If the intended supervisor or terms change, the student reviews the change and generates a replacement code.

The browser implementation expires unused codes after 24 hours and shows their expiry. This is a prototype engineering default, not a confirmed school policy; production should configure it explicitly. Codes use 128 bits of browser-generated randomness and a SHA-256 digest in the saved demo record; the raw code is shown to the generating student for copying. Optional QR sharing remains future work. The live service must retain unpredictable, single-use codes, exclude usable secrets from logs/maps/notification previews and enforce rate limits on the server. Issuing a replacement revokes earlier unused codes for the same pending link; the student can cancel a code before redemption.

Do not require an exact arrival time, GPS check-in or another OTP just to generate an ordinary supervision code from an authenticated student session. Existing account/session security still applies. Students can keep dated drafts while linking is pending; a pending code conveys no access to their work.

## 5. Supervisor's first action: Add supervisee

Keep the approved supervisor dashboard layout. Place a prominent **Add supervisee** action and **Supervision code** input first on the home screen, followed by the supervisor's supervisee list and pending reviews. An empty account explains: **Ask your student to generate a supervision code in SIWIT and share it with you.** Do not label this input Student ID.

The default small-business supervisor preset explicitly includes **accept and supervise at this training site**. Grant it deliberately during verified onboarding or an authorised business invitation. It permits the person to accept a code addressed to themselves and create their own assignment at that site. It does not grant colleague management, assignment of other supervisors or business-wide student search. Supervisor-review permission alone cannot redeem codes. An employer can disable further admissions or withdraw this capability while preserving existing supervision.

The authorised supervisor signs in with their own email/OTP, enters the code and sees a minimal preview: student name, institution/course, training site, period and schedule. No logbook, signatures, private evidence or unrelated roster data is disclosed before acceptance. Invalid, expired or out-of-scope codes return a generic explanation without identifying a student.

The supervisor selects **Accept and add supervisee**, confirming that the workplace can take this student and that they will supervise the displayed period. They can instead decline the proposed link or leave it unredeemed. Decline creates no assignment, gives no continuing student access and records a reason/status visible to the student. An already-used code cannot be used to add another student or supervisor.

Code states are **Issued → Accepted/consumed**, **Declined/closed**, **Expired** or **Revoked**. Declining closes that code; trying again requires fresh student consent/code. A valid preview alone does not consume it. An invalid attempt by another account cannot revoke or consume the student's invitation.

Successful acceptance atomically records employer acceptance, the named dated supervisor assignment, the consumed invitation and an auditable placement relationship. No separate intake approval or second supervisor-confirmation screen follows unchanged terms. Persist the notification event with that transaction and deliver it with retry/deduplication; a delivery failure cannot undo an accepted relationship or require the student to regenerate a used code.

## 6. Placement status, notifications and logbook prefill

Acceptance confirms the relationship. Start dates remain factual: a future-dated placement is **Scheduled** until its agreed date; a placement that starts today becomes **Active**. An overdue acceptance does not manufacture attendance or retrospectively certify drafts. Record the agreed training dates separately from the acceptance/audit timestamp.

Suggested student notification when training starts today:

> Your industrial training at [Business name], [Training site/address], starts today. Your supervisor is [Supervisor name].

For a future start: **Your placement at [Business name], [Training site/address], is confirmed. Your supervisor is [Supervisor name]. Training starts on [Date].** For a relationship recorded after its agreed start, say **Your supervisor connection is confirmed for the training period beginning [Date]** rather than claiming the training starts now. Use the supervisor's recorded title only when supplied; do not infer Mr/Mrs or gender. Show full details inside the authenticated app and keep email/lock-screen previews minimal.

The student and supervisor can see the confirmed link. The institution sees placement status for its own rostered student within staff scope and entitlement, without an approval queue. The same supervisor can add eligible students from several institutions; each school's access stays limited to its own students.

Populate the student's pinned logbook template with known source-backed values:

| Field | Source and boundary |
| --- | --- |
| Student and institution particulars | Claimed eligible roster/profile and the student's institution/template version |
| Establishment name, actual location/address | Verified business and approved physical training site |
| Organisation size | Representative's declared Small/Medium/Large value, attributed and dated |
| Training activities, organisation description, employee count | Actual supplied profile facts where that template requires them; unknown values remain blank |
| Industry supervisor name and title | Named authorised account and dated assignment, not student-entered free text |
| Training dates and scheduled days | Terms explicitly agreed by student and supervisor |

Keep a provenance/versioned snapshot for the placement. Later business-profile edits must not rewrite signed documents. Do not invent an organisation chart for a one-person centre; retain a truthful simple structure or ask for the school's required field. Verification does not fill attendance, weekly remarks, grades, signatures, visit comments or ITF fields. Only students write daily entries; supervisors supply their own weekly remarks/signature/date and final assessment through the established flow.

## 7. Changing centres, supervisors and permissions

Changing centre begins with the school's applicable change-of-attachment rule, including the written permission described in the supplied Caritas form unless that school confirms a different current rule. This is distinct from routine workplace verification. The student chooses the new verified site and supervisor, agrees new terms and generates a fresh one-time code.

Keep the existing placement in effect while a transfer code is pending; generating or cancelling a code alone does not abandon it. Acceptance commits the agreed non-overlapping end/start dates atomically. For a future transfer, the new relationship remains Scheduled and the old relationship ends on the agreed boundary. Reject a conflicting active placement; never silently move the student or reset their logbook. Preserve old work, signatures, dates, template versions and pending-review history.

After the old period ends, the former supervisor cannot supervise new-period work. Any continued access to their own historic period for overdue reviews must be explicitly retained under the school/account policy; removal or suspension still revokes it. The new supervisor gets no default access to unrelated prior-centre evidence and cannot automatically certify work they did not supervise. Supervisor replacement at the same business uses the authorised dated handover rules rather than impersonating the previous signer.

Revoking a supervisor role, closing admissions, suspending a business/site, changing token terms or cancelling student eligibility invalidates affected unused codes. Closing admissions alone does not remove existing review rights. Role or organisation removal preserves other lawful memberships and authentic history. Block self-review where the student and supervisor are the same global identity, even through different emails/roles; a student-controlled employer requires independent conflict review.

## 8. Backend requirements for the later implementation

Persist named identities, active organisation memberships/capabilities, verification decisions, approved training sites, training type, declared size, school rosters, consent versions, one-time supervision-code digests/status/expiry, placements, dated assignments, profile snapshots, notification outbox events and audits. Role invitations and supervision codes are separate records with separate purposes.

At redemption commit, recheck authenticated identity, named token recipient, active accept-and-supervise grant for that site, current business/site approval, student eligibility, applicable school-change rules, agreed terms, expiry/revocation, configured hard capacity if used, conflicting periods and token-use state. Creation also checks eligibility and valid target authority. Do not expose arbitrary student lookup or trust browser-local state. Student/supervisor core access follows the existing billing contract; a school billing lapse alone must not silently cancel an eligible student's permitted core link.

Use a database transaction and uniqueness/concurrency controls: either acceptance, assignment, code consumption and outbox persistence all commit, or none do. Two simultaneous redemptions cannot create two placements. An authenticated retry by the same accepting supervisor returns the existing result without a second assignment/notification; another actor gets no access. Requests racing a revocation or transfer must evaluate the authoritative state at commit. Retain minimal audit attribution without retaining usable secrets or leaking student data across tenants.

## 9. Implementation acceptance checks

1. A verified one-person centre completes onboarding as owner and supervisor with one named account, one actual site and no mandatory staff/hierarchy setup.
2. Organisation size and training type appear early; all pilot dashboards omit Student Requests. Enterprise delegation remains optional future scope.
3. Add supervisee is the first clear supervisor action and works on a phone within the approved dashboard layout.
4. The student sees and consents to the exact named supervisor, business/site and terms before generating a code. An ordinary Student ID or OTP cannot link them.
5. The intended authorised supervisor accepts the code; employer acceptance, assignment, code consumption and notification persistence occur together. No redundant unchanged-terms confirmation is needed.
6. Invalid, expired, revoked, reused, forwarded-to-another-supervisor, wrong-site and superseded codes fail without exposing student details. Another supervisor cannot use a leaked code.
7. Decline/no capacity creates no assignment. Pending/suspended businesses, removed supervisors, disabled admissions, ineligible students and self-review cannot activate a link. Configured hard slot limits cannot be exceeded by a race.
8. Repeated clicks/network retries create one relationship and one logical notification. Concurrent redemption/revocation cannot leave a consumed code without an assignment or permit access after revocation.
9. Future starts and late acceptance use accurate statuses and notification dates; no attendance is invented. Logbook prefill uses known facts and preserves source/version.
10. Several students and schools can share a supervisor account while school, site, student, evidence and export isolation holds.
11. A fresh code can establish an authorised centre transfer without overlapping periods, loss of historic records or automatic disclosure/certification of old-centre work.
12. Signed weekly remarks retain the real supervisor, signature, reviewed version and signing date; missing values remain unresolved. Existing completed-only institution downloads and student-only daily entry rules remain intact.

## 10. Delivery boundary

The approved Student, Institution and Workplace supervisor layout remains in the shared dashboard. The old four-stage checklist, Student Requests queue and separate pilot acceptance/assignment screens are removed from the active journey. Advanced business hierarchy is optional, with no Student Requests destination.

| Area | Browser-local implementation | Required before live use |
| --- | --- | --- |
| Business onboarding | Declared size/training model, one-site setup, director's explicit personal-supervision request or named supervisor invitation | Independent evidence checks of the actual business, physical site and representative; durable applications and decisions |
| Supervisor account | One owner/director account can hold workplace-supervisor plus exact-site `sign_logbook` and `accept_and_supervise`; ordinary review-only supervisors gain no admission authority | Secure named identity/session, live email verification and server-authoritative grants/revocation |
| Employer invitation | Personal-email-bound named invitation, seven-day expiry, revocation, scope/site/inviter rechecks and membership merge on acceptance | Actual email delivery, secure token storage and audited server activation; no public Supervisor signup |
| Student consent | Exact business/site/supervisor/period/workdays shown before consent; one-time code, digest, expiry, cancellation, replacement and local attempt limits | School-authoritative roster/eligibility, global identity/conflict checks and server-enforced secret/rate-limit policy |
| Add supervisee | Minimal preview; accept or decline; current fictional verification/capabilities checked; accepted link, dated assignment, code consumption and notification saved together | Database transaction, locking/unique constraints, capacity checks across all students, durable outbox and delivery retries |
| Records and dates | Scheduled/active/ended status follows the agreed training period; saved profile snapshot feeds known logbook details; named assignment/work-date checks gate supervisor review | Tenant-isolated persistent records/private evidence and production export access; no automatic attendance or signatures |
| Transfer | New bound consent code and declared school permission; dated boundaries and previous records retained in local state | Authoritative school permission, race-safe transfer/handover and historic review policy |

Implementation is in [the supervision domain](siwes-platform/lib/supervision.ts), [account contract engine](siwes-platform/lib/account-contract.ts), [shared dashboard](siwes-platform/app/dashboard.tsx), [business management](siwes-platform/components/business-dashboard.tsx) and [auth screen](siwes-platform/app/auth-screen.tsx). The fictional Coal City director demonstrates the combined account. Browser storage is editable and does not synchronise between devices; on-screen OTPs send no email, and a fictional Verified state is not an independently verified organisation. Local atomic updates/retry tests do not prove database concurrency, durable delivery or production security. Complete the server requirements and school approval checks before live records are used.
