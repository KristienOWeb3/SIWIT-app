# SIWIT supervisor plan for the 2027 Caritas pilot

Prepared 30 September 2026 after reviewing the public SIWES portal; implementation status updated 1 October 2026. Proposal for school review, not an approved school policy. The pilot starts with small businesses that control a business email and have a website and a corroborated physical training location. Platform admin verifies business/owner authority once; the employer then controls acceptance and supervisor delegation. The school does not verify each workplace. No SIWES API is required. [The account and access contract](siwit-account-access-contract.md) governs verification, delegated roles and removal. Exact arrival times are removed; no official partnership is assumed.

Latest pilot revision: [small-business onboarding and Add supervisee](siwit-small-business-supervision-flow.md) governs student linking. Start with school-referred businesses and skills-training centres; a director can own and supervise through one named account. Student Requests, mandatory intake queues and enterprise hierarchy setup are outside the pilot. The prototype now demonstrates this journey using fictional browser-local records, not an implemented production service. The old four-stage checklist and separate request/appointment screens are removed from the active pilot journey.

Current demonstration covers early size/training-model onboarding, personal-supervision or named email invitation, bound expiring consent codes, Add supervisee acceptance/decline, current named-assignment review and source-backed logbook snapshots. Weekly remarks retain the actual supervisor name, signature and signing date. Live OTP, independent organisation/site/representative checks, school-authoritative eligibility, a persistent verified registry, server transactions/private exports and reliable notification delivery remain prerequisites for using real records.

## Outcome

An industry supervisor can confirm a student's attachment, review a week, correct attendance, add a remark and sign the reviewed version from a phone. The school can establish who signed, what they signed, which workplace and period they covered, and which records remain unresolved. Students retain the school's familiar logbook layout.

## Source and school decisions

The supplied `Logbook formart.pdf` has attendance on printed page 5, end-of-programme assessment on printed page 6, weekly work and supervisor remarks/signatures, a separate institution-supervisor section and an ITF section. Its introductory page requires written Careers Department permission for a change of attachment. A Monday-Saturday chart is not proof of a six-day workplace schedule: the attendance example uses days present divided by scheduled days, such as 3/5.

Before implementation is treated as school-approved, the coordinator must settle:

- Which logbook edition and page layout apply in 2027, including whether unused attendance rows must remain on the export.
- Whether digital sign-offs are accepted, or physical signatures/stamps remain necessary on printed records.
- The assessment's exact score limits, treatment of sub-items with maximum 5, and total/percentage calculation. Do not assume ten identical scores out of ten.
- Whether photos are compulsory, allowed alternatives for confidential workplaces, and how diagrams are used. The supplied form allows sketches/diagrams where applicable; it does not establish a compulsory photo every week.
- Acceptance of SIWIT's independent business-verification/appointment process, exception route, late-review/escalation policy and paper fallback. The school does not verify every ordinary workplace request; official API integration is optional future work.
- What an authorised replacement supervisor can assess when the earlier supervisor leaves, including final-assessment responsibility.
- The named school sponsor, pilot operator, support contact, data handling rules and success criteria.

## Employer-controlled acceptance and supervisor appointment

Backend update, 19 October 2026: add [Prembly CAC lookup](siwit-prembly-kyb-backend-plan.md) to business-registration checks. It supplies evidence to platform review; it does not verify representative authority or a training site, appoint supervisors, accept students or confer ITF approval. Validate in sandbox and confirm pricing/access before production. Retain manual review for inconclusive results and provider outages. Existing school-adoption decisions and evidence requirements remain separate.

### Normal path for the small-business pilot

1. A school/student introduces a willing small business or learning centre. Onboarding starts with declared Small/Medium/Large size, training type, actual site and whether the director supervises personally. Platform admin independently verifies business identity, business-email control, website, physical training site and representative authority once. A director can explicitly receive owner, supervisor and site-scoped accept-and-supervise grants together; no extra staff or self-invitation is needed. Otherwise the employer invites one authorised named supervisor.
2. A rostered student selects the verified business/site and named supervisor, agrees the dates and schedule, then generates an expiring one-time supervision code. The code is bound to that student, supervisor, site and terms; a permanent UID cannot authorise supervision. A missing business uses onboarding/support, not a school verification queue.
3. The supervisor signs in with their personal/individual email and OTP. Their first clear action is Add supervisee. They enter the code, review minimal student/period details and choose Accept and add supervisee if the workplace can take them. The site-scoped accept-and-supervise capability is explicit; supervisor-review rights alone cannot admit students.
4. One transaction records employer acceptance, the dated named assignment, code consumption and a notification event. The student gets the confirmed business/site/supervisor details and known logbook fields are prefilled. A future start remains Scheduled; use the actual agreed start date rather than claiming every accepted placement starts now. No separate intake approval or unchanged-terms confirmation follows.
5. Decline, expiry, revocation or a wrong supervisor/site creates no assignment. Codes are single-use, unpredictable, revocable and checked at commit alongside current verification, eligibility, authority, conflicts and any configured hard capacity. Retries cannot create duplicate placements. Students may save dated drafts while pending; no attendance, grades or signatures are generated by linking.

The school receives status and exceptions, not an approval task for every workplace. Employer authentication, capacity, individual acceptance and supervisor assignment remain distinct facts recorded through one clear acceptance action. An existing employer reuses its verified identity for subsequent students, each with their own consent and one-time code. The registry supports relevant organisational internships and skills-training centres; listing and school eligibility are separate from verification.

### Missing employers and disputed authority

Let the student suggest a missing workplace and direct its representative to Business registration. Platform admin handles initial identity/location/authority review, returns missing information or rejects unsupported claims. Missing public SIWES-directory membership is not automatic rejection. If the business email or representative authority is disputed, use controlled platform support; preserve pending student work while resolving it. The school has no routine employer-verification queue. Do not turn a student-entered contact, registration number, website or map pin into signing permission. A student-controlled workplace needs an independent conflict review. Trusted onboarding is not fully automatic.

### Enterprise: optional expansion

The following delegation model is retained for later expansion. It is not a mandatory small-business onboarding checklist or a requirement to expose Student Requests during the pilot.

A verified enterprise can use optional district/location units above approved physical branches, with business staff appointed as District, Location or Branch Access Managers. Owners explicitly authorise senior managers to appoint/remove allowed lower-tier managers within their subtree; local staff grant/remove supervisor roles within scope. There is no routine owner/platform approval for each local action. Small businesses can skip intermediate units. Routine supervisors use their own emails and gain no company-wide rights. A local branch still needs corroborated representative authority and physical location; missing a central mailbox never lets a student appoint a supervisor.

Use stable unit/branch IDs and an acyclic same-business tree. Descendant scope is explicit and resolved against current relationships; branch moves require common-ancestor structure permission, impact preview and audit. Keep explicit branch grants and historic sign-offs; remove former inherited access immediately. Local managers receive local team/intake/assignment/handover queues and reminders; the owner receives permitted aggregates and escalations. Geography alone cannot confer authority.

The same supervisor account may hold separately authorised assignments for students from several schools. A school sees its own students; a supervisor sees only assigned records. Business-staff and supervisor roles can coexist without conflating permissions. Removing a supervisor role closes affected signing while preserving other authorised staff duties/branch grants; unit and organisation removal have separate scopes. Managers cannot change owners, themselves, peer/senior managers or a wider scope; only explicitly delegated senior managers can change permitted subordinates. Preserve other organisations' memberships.

Institution onboarding confirms the school's first owner's authority once and can reuse formal pilot participation evidence without a repeated accreditation exercise. The owner invites/removes staff and can appoint a Staff Access Manager for ordinary staff within delegated scope. Roster Managers add eligible students; Reviewer, Visiting Officer, Announcement Publisher, Template Editor and Billing Manager permissions remain explicit. Platform admin can verify, return, reject, suspend and restore both entity types with an audit record.

## Routine supervisor experience

Home opens with a prominent Add supervisee action and Supervision code input, followed by the supervisee list and pending reviews within the approved layout. Other destinations cover assigned students, Student assessment and Account/help. Do not expose Student Requests in any pilot dashboard. Enterprise access administration appears only when that later mode is enabled and the account has permission. Core supervision is free and works in a mobile browser without an app installation.

When a different supervisor is needed, SIWIT sends their employer-issued role invitation; the director supervising personally uses the roles explicitly accepted in onboarding. Student placement confirmation follows authenticated code redemption, not an unsolicited student-contact claim. Use the supervisor's selected reminder channel after activation. Start with an email digest and a secure link to the pending review queue. Authentication is still required; an email link never approves or signs records. Notifications avoid sensitive logbook contents and usable codes. Do not add WhatsApp delivery until that channel is selected and operationally configured.

For each student and submitted week, show:

1. Student name, school, branch, period and week dates.
2. The student's own descriptions and permitted supporting material.
3. Attendance claims against the agreed schedule, with public holidays, leave and non-working days distinguishable.
4. Controls to confirm reviewed claims, mark exceptions and return specific work for correction.
5. A weekly remark, then an explicit Review and sign action summarising the scope of the attestation.

Batch attendance confirmation requires the supervisor to inspect the week's dated claims. Reviewing a work description does not automatically confirm attendance. No arrival-time field or exact-time requirement is collected. Missing information is unconfirmed, not automatically absence. Punctuality on the school's assessment remains a human evaluation, without deriving it from nonexistent arrival data. Keep actual submission and sign-off timestamps for audit; those are not workplace arrival times. Target a routine review in roughly 2-3 minutes per student-week, then measure this rather than promising it.

No bulk signing of unseen weeks or different students. Signature drawing can be reused as an image only with consent and a new explicit authenticated sign-off for each version. Students cannot supply or apply the supervisor's signature. An authenticated sign-off records the signer, assignment, timestamp, document version and approved content; the drawn image alone is not the evidence of approval.

## Corrections and operational exceptions

Submitted versions are preserved. A correction creates a new version showing the change and reason; it must be accepted and re-signed if signed content changes. Never mutate a signed week silently. Attendance and work-review statuses remain separate.

Remind a supervisor of a pending review after submission according to the agreed cadence. A suggested pilot rule is one reminder after three days, then school visibility after seven days; these are proposed thresholds. Escalation creates a follow-up task, not an automatic approval or a student penalty.

If a person leaves or their supervisor role is removed, immediately close affected signing/access grants, invalidate affected pending invitations/codes and expose unfinished work to the owner or authorised local manager. Retain other staff duties if only the supervisor role is removed. The owner or an explicitly authorised Assignment Coordinator appoints a replacement, who verifies their own email and accepts a dated assignment. A one-person centre needs no extra coordinator; if its sole owner is unavailable, platform support uses controlled authority/ownership recovery and unresolved work remains visible. No fresh owner/platform approval is needed for routine authorised local appointments. Preserve old signatures; historical pending weeks need an evidence-based school-approved exception decision rather than automatic certification. Recheck authority at sign-off commit. Suspected fraudulent approvals remain flagged and traceable.

If a workplace refuses digital participation or has poor connectivity, use the school-approved paper process. Record the paper source, signer and review method as a different provenance type. The student or a staff member uploading paper does not become its signer. Staff transcription must be labelled and confirmed or verified under the agreed process. Maintain export and recovery routes so an outage cannot strand a compulsory record.

Workplace changes require the written permission described in the supplied form, subject to confirmation of the 2027 rule. The student generates a fresh code for the new verified site/supervisor; creation alone does not end the old placement. Redemption atomically commits agreed non-overlapping transfer dates. Keep previous placement periods, pending work, reviewer scopes and records. A transfer must not give the new workplace access to unrelated old workplace information or certify unseen past work.

## Completion

The final supervisor task has the school's attendance summary/comment, approved assessment rubric, overall evaluation, and explicit final sign-off. Support multiple dated supervisor periods and the school-approved final evaluator. No automatic marks, invented comments, signatures or employer stamps. Institution visit comments belong to institution staff; the ITF section stays for the appropriate official process.

Export the school-approved format with versioned records and traceable sign-offs. Permit a clearly labelled draft export before completion for checking or paper fallback, and a final export after required reviews. If the school still requires a physical stamp, leave the designated space for it. A private verification reference may open a minimal authenticated verification view; do not expose a full logbook publicly through a QR code.

The SIWES writing skill can improve wording from the student's real notes. It does not verify attendance, confer supervisor authority or produce official sign-offs. Student-approved wording is submitted as the student's account; subsequent signed versions remain locked.

## Backend prerequisites

Keep public listings separate from employer identity, approved physical training branches and acceptance. Persist institutions, users/multiple memberships, capability/scope pairs, district/location/branch parent relationships, allowed subordinate-manager delegation, verification decisions, placements, dated supervisor assignments, entry versions, attendance, sign-offs, assessments and audit events. Support current-tree scope checks, invitation rechecks, separate role/unit/membership removal, protected ownership transfer, duplicate resolution and recovery.

The pilot additionally needs declared size/training type, bound supervision-code digests/consent/expiry/status, atomic accept-and-supervise redemption, placement profile snapshots and a durable notification outbox. Include every acceptance check in the Add supervisee specification. Advanced unit/delegation controls remain later work, with a direct single-site model first.

Apply server/database access checks before every query, mutation, export and evidence download. An account's role alone is insufficient. Supervisors require the correct student, branch, assignment and period; school owners/staff require their scope and applicable entitlement. Student and supervisor core access continues when school billing lapses; authorised billing/recovery/revocation remain possible but expanded grants wait for renewal. An exceptional historical-review assignment must be explicit and audited. Access Manager capability alone grants no review/signing rights.

Resolve the current API's institution-wide supervisor access and limit-before-tenant-filter behaviour. Remove or align older institution-created placement and daily-entry review actions with the approved flow. Add separate authority, branch and assignment data; `supervisor_name` text is not an access boundary. Keep photos/signatures private, use secure revocable sessions and demonstrate backup restoration.

Pilot acceptance checks cover one-person owner/supervisor onboarding, bound one-use codes, consent, accurate start-date notifications, logbook prefill, atomic redemption/retries, verification, revoked invitations/sessions, owner/revocation races, denied self-review and cross-school/student access. Prove review retries/versioning, signed corrections, rubric/layout, preserved transfers/handovers, paper provenance, billing lapse and recovery. When enterprise delegation is introduced, add the account-contract district/location subordinate-manager, scope, unit-move and local-queue checks. Existing demo unit tests do not establish production enforcement.

## Delivery and school adoption

1. October-November 2026: obtain a named Caritas sponsor; agree the decisions above; approve a fictional populated printout; test the workflow with about five real supervisors using fictional data. Explain the value as faster weekly review, fewer lost records and clear visibility of missing sign-offs.
2. November 2026-January 2027: implement durable identity, small-business onboarding/verification, the school-referred registry, one-time Add supervisee codes, scoped assignments, weekly review, versioned sign-offs, final assessment and private export. Dates are proposed sequencing, conditional on capacity and the school's actual calendar.
3. Before the 2027 cohort: run a four-week parallel pilot with approximately 10-20 eligible students and 3-5 verified small businesses with business email, website and corroborated locations. Include several-student supervision, delegated staff/supervisor removal and a rehearsal of a handover. Obtain authorisation before using live records. Paper remains available under the school's rule. Large-company branch onboarding is a later expansion.
4. Expand only after the coordinator accepts the output and pilot results. Keep enterprise onboarding, nationwide directory expansion and paid AI outside the first rollout's critical path.

Suggested pilot targets, to agree before measuring: at least 90% of invited supervisors activated within seven days; at least 90% of submitted weeks reviewed within seven days; median routine review time no more than three minutes; every sign-off traceable to an authorised person and version; no unresolved access-isolation defects; successful backup restoration; and school acceptance of the final export. Measure denominators and record reasons for exceptions. A missed target triggers investigation and another pilot pass, not claims of readiness.

The school pitch: use the school's existing placement relationships to onboard small businesses and learning centres; a verified director/supervisor accepts a student-supplied code and adds the supervisee from their phone. Students keep the familiar logbook, workplaces complete their weekly responsibilities, and the coordinator sees placement status and missing reviews without approving every workplace. Present measured pilot results rather than claiming that the system has no flaws.

## Optional future partner API

An official SIWES/ITF API is not a pilot dependency. If access is later authorised, establish the following contract before using it as evidence of employer identity or delegation. Never collect an employer's SIWES password in SIWIT.

Required contract: stable employer/branch IDs; authenticated employer representatives and branch scope; identity-claim or federated sign-in support; employer-controlled student acceptance and dated supervisor delegation (or explicit permission for SIWIT to manage them); changes/revocations; record provenance and freshness; and permitted placement reporting. Intake availability is desirable, but individual acceptance remains mandatory. Public pages describe capabilities, not endpoint contracts. No public API specification was found in the pages reviewed.

If placement reporting is permitted, record the mutual agreement locally and deliver it reliably to the official system. Keep retries and integration acknowledgement separate from acceptance; school policy determines whether acknowledgement gates an official status. Read-only directory access alone does not support this complete flow.

## External reference

ITF's published SIWES procedures assign employers responsibility for appointing industry-based supervisors and completing assessment instruments: https://itf.gov.ng/pdf/SIWES%20Work.pdf . SIWIT does not replace SCAF/Form 8 or claim ITF integration. Caritas's 2027 decisions remain to be confirmed.
