# Institution onboarding and payment flow review

Reviewed 19 October 2026 against the current repository. Scope: review and document gaps; no application changes. This records the founder's clarified flow and distinguishes it from existing implementation. Existing business, supervisor and student-consent requirements continue to apply.

## Agreed product flow

1. A school approaches SIWIT to use its logbook service.
2. A platform administrator can create the institution and identify its named school administrator, using that person's email. The school should not have to register a second institution to take ownership.
3. The school either pays through the platform or pays the SIWIT team directly. A confirmed platform payment or an authorised admin's recorded team payment activates the same institution access.
4. The school administrator signs in and adds students using their email addresses, names, registration/matriculation numbers and relevant academic details. Authorised school staff can do this within their existing roster permissions.
5. Each student verifies the rostered email, claims their own record and receives the school-provided details. Adding a roster record and delivering an invitation are separate operations that must both be accounted for.
6. Industry/business onboarding and named supervisor onboarding remain necessary. The existing student-consent and supervisor acceptance flow connects each student to their workplace and supervisor before supervised logbook work.

The institution is the customer and funds student access. Paying for the service does not itself establish the school representative's authority, appoint a supervisor or approve a placement. School authority can be established from the participation/appointment evidence already collected by the SIWIT team.

## What exists and what is missing

| Requirement | Current evidence | Gap |
| --- | --- | --- |
| Admin adds a school | Admin console offers verification, directory, audit and support. `signUpAccount` creates an organisation through applicant registration; the institution POST endpoint registers the caller as owner. | No dedicated admin-created institution flow with an intended school owner and owner activation. |
| School pays through platform | OPay checkout, status, webhook and settlement code exists. The current institution dashboard invokes a browser-local renewal simulation. | The displayed school journey is not a verified end-to-end live payment flow. Connect it to authoritative billing and confirm settlement before activation. |
| Team receives payment; admin marks paid | Prototype entitlement provider is restricted to `OPay simulation`; the database payment model is oriented around OPay attempts. | No team-payment action or audit record with receipt/reference, amount, payment date, recording admin and access period. |
| School adds students by email and basic details | Prototype roster supports email, matric number, department and session, with scoped permission and entitlement checks. The older server action stores email and student number. | Full student name is missing from both roster paths. Server storage also lacks the prototype's department/session fields. Course should be represented separately if the school needs it. |
| Students receive and claim invitations | Prototype sign-in finds eligible roster records and supports claiming after a displayed demo OTP. Server OTP and session-linking routes exist separately. | Adding a student does not send a welcome invitation. Connect delivery, resend/failure status and verified-email claim to the same authoritative record. |
| Newly added school uses its own dashboard | Institution dashboard resolves an entry from fixed `INSTITUTION_PERSONAS` and falls back to the first persona. | New school onboarding needs dashboard context derived from the authenticated institution membership. Creating an organisation record alone will not complete this journey. |
| Businesses and supervisors still join | Prototype includes business registration, verification, personal director supervision, named supervisor invitations and consent-code acceptance. | Preserve this model. The older server schema/routes still use institution-owned workplaces and school-created placements, rather than the newer business-owned supervision model. |

Evidence locations, relative to the repository root:

- `siwes-platform/app/admin/page.tsx`: admin tabs and existing actions.
- `siwes-platform/lib/account-contract.ts`: `StudentRosterRecord`, `InstitutionEntitlement`, `signUpAccount`, `claimRosterRecord`, `addRosterStudent`, `renewInstitutionEntitlement`.
- `siwes-platform/components/institution-dashboard.tsx`: fixed persona resolution, student form and OPay simulation.
- `siwes-platform/app/auth-screen.tsx`: demo OTP and roster activation.
- `siwes-platform/app/api/institutions/route.ts`: applicant-created institutions.
- `siwes-platform/app/api/data/route.ts`: `addStudent`, `addWorkplace`, `addPlacement`.
- `siwes-platform/app/api/auth/request-otp/route.ts` and `app/api/session/route.ts`: existing server OTP and membership linking.
- `siwes-platform/app/api/billing/`, `siwes-platform/lib/billing.ts` and `siwes-platform/db/schema.sql`: payment and entitlement code.
- `siwes-platform/lib/supervision.ts` and `components/business-dashboard.tsx`: current prototype supervision path.

## Minimum additions

### Platform administration

Add **Add institution** with school name, official contact details and the named school administrator's name/email. Record the platform actor separately from the school owner. Keep ownership pending until the intended person verifies their email and accepts. Check for an existing institution before creating another account for the same school.

Add **Record team payment** to the institution's billing record. Record amount, currency, received date, method, receipt/reference, covered access period, recording admin and recorded timestamp. This action is restricted to authorised platform admins; a school cannot confirm its own manual payment. Corrections should preserve the original payment history.

Both payment routes should update one entitlement source. Duplicate callbacks or repeated manual submissions must not activate access twice. Renewals should preserve remaining paid time. The existing prototype renewal starts a fresh 365 days from today; the SQL OPay settlement already handles early renewals separately, so the rules need aligning.

Display school verification, owner activation and paid access as separate states. A paid institution with an unclaimed owner account should show the next activation step clearly.

### Institution and student onboarding

The initial roster form should collect full name, email, registration number, department/course and academic session. Store the school-provided details and carry them into the student's account and logbook. Restrict corrections to the appropriate person and retain an audit history.

Show invitation state independently from roster eligibility: unsent, sent, failed, claimed or revoked as applicable. Provide resend and email correction. A corrected email must not leave an old invitation able to claim the record. Bulk CSV import is a useful later addition, not a requirement from this request.

Enforce duplicate email and registration-number rules within the institution and relevant session. Claim operations must identify the intended institution record, be safe to retry and avoid changing another school's roster entry. Currently `claimRosterRecord` selects by email/matric without an institution parameter, updates rows by email and appends a membership on every successful call; these need explicit coverage before multi-school use.

Use the actual authenticated membership to open the school dashboard. School A must only manage School A's roster; multiple memberships require an explicit organisation choice.

### Keep industry and supervisor onboarding

Retain the current intended sequence:

1. Register or assist with onboarding the business and its physical training site; verify the organisation and representative.
2. The director explicitly chooses personal supervision, or an authorised business representative invites a named supervisor.
3. The student chooses the verified site/supervisor and generates a consent code for the agreed dates and terms.
4. The intended authorised supervisor accepts the code, creating the placement and their assignment together.
5. The supervisor reviews only assigned student work; one supervisor can serve students from multiple institutions.

School payment and roster entry must not silently replace any of these steps. Reconcile the older school-controlled placement endpoints before connecting the newer interfaces to them.

## Rules needing explicit product decisions before implementation

- **Access period/pricing:** retain the existing 365-day institution model as the review baseline. The new request does not establish a price, per-student charge or per-cohort package; the demo's displayed fee is not a newly agreed price.
- **School self-registration:** admin creation is required. Keeping self-registration as an additional route is compatible with the request, but it should resolve to the same institution lifecycle and avoid duplicate schools.
- **Payment lapse:** the existing contract preserves already-authorised student and supervisor core work while limiting school academic access and new grants. Retain that baseline unless deliberately revised; clarify whether an unclaimed student can first activate after the school's entitlement expires.

An additional implementation defect affects expiry: prototype entitlement checks use status alone and do not compare `expiresAt` with the current date. The dashboard also treats a missing entitlement differently from the domain guard. Both should agree on unpaid, active and expired access before introducing manual payments.

## Acceptance checks for the implementation

1. Admin creates an institution; the intended school administrator claims it without creating a second institution. Non-admin creation through that endpoint is denied.
2. A verified platform payment and a recorded team payment grant equivalent access for the correct institution. Pending/failed payments do not grant access; duplicate submissions do not extend it twice.
3. Team payments record actor, evidence/reference, amount and dates. School users cannot mark themselves paid. Payment does not bypass school authority verification.
4. A new paid school opens its own dashboard and adds a named student with email, registration number and academic details. Unpaid or out-of-scope roster additions fail.
5. The intended verified email claims the correct school record once; wrong-email, revoked, repeated and multi-institution claims do not create duplicate or cross-school access.
6. Delivery failures can be retried without duplicating the roster. Student details survive activation and prefill the correct logbook.
7. Business/director onboarding, supervisor invitations, consent-code acceptance and review still work across students from multiple schools.
8. Expiry and early renewal work by date, and existing student/supervisor work follows the agreed continuity rule.

## Verification and delivery boundary

Ran `npm test -- lib/account-contract.test.ts lib/demo-auth.test.ts lib/supervision.test.ts lib/opay.test.ts`: **4 test files, 100 tests passed**. These validate existing domain/auth/supervision and OPay-related tests; they do not prove the missing flows exist or establish live payment/email delivery.

This was source inspection plus existing tests. No live Supabase queries, real payment, email delivery or browser end-to-end validation was performed. Application code, schema, dependencies and existing product documents were not changed. The only added file is this report.

Recommended order: align the institution/payment/roster contract, add admin creation and team payments, complete named student invitations and dynamic school routing, then connect and validate the server flows while retaining the supervision model. Production readiness remains unverified until the browser prototype and server model are reconciled and tested together.
