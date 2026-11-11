# Prembly KYB backend plan

Decision: 19 October 2026. **Prembly is the selected planned provider for Nigerian CAC registration lookup.** Vendor approval, pricing, credentials, implementation and live verification remain outstanding. CAC VAS is a possible future alternative; the pilot does not need two integrations.

This supplements the [product plan](siwes-platform-product-plan.md), [business brief](SIWIT-project-business-brief.md), [account contract](siwit-account-access-contract.md) and [small-business flow](siwit-small-business-supervision-flow.md). Provider selection does not change school eligibility policies or supervisor permissions.

## Backend responsibilities

| Service | Responsibility |
| --- | --- |
| Next.js server and hosting | Authenticated operations, validation and authorisation |
| Supabase | Database, authentication, memberships, private storage and audit records |
| Resend / configured email provider | OTPs, invitations and notifications |
| OPay | Institution platform payments and verified settlement |
| Prembly | CAC registration evidence supporting business KYB review |
| Maps/address services | Location context, not independent verification |
| Optional AI/report services | Existing document assistance; no verification or approval authority |

Prembly does not replace authentication, verify institution-owner authority, approve a training site or appoint supervisors. Registry status, representative authority, site approval, listing visibility and vacancies remain separate facts.

## Integration scope

Use **Basic CAC by default**, with **Advanced CAC only for justified reviewer escalation** requiring additional affiliate/director information. Do not collect detailed personal information for every application.

- Basic endpoint: `POST https://api.prembly.com/verification/cac/basic`.
- Advanced endpoint: `POST https://api.prembly.com/verification/cac/advance`.
- Inputs: `rc_number`, explicit `company_type`, optional `company_name`.
- Documented types: BN, RC, IT, LP and LLP. Always send the applicable type instead of accepting the RC default for business names.
- Server authentication: `x-api-key`. Proposed application secret: `PREMBLY_API_KEY`, never a `NEXT_PUBLIC_*` variable. This is a planned configuration name, not an implemented setting.

Confirm test/production environments, current contracts and credentials during implementation. Put the provider behind a small server adapter so replacement does not change SIWIT permissions.

## Onboarding and admin decisions

1. The representative supplies legal/trading name, registration type/number where applicable, actual site, training activities and authority evidence. Student-submitted contacts are suggestions, not grants.
2. An authenticated server operation validates the application and requests Basic lookup. Restrict scope, rate-limit billable calls and prevent a public arbitrary-company-search endpoint.
3. Match entity type, registration number and legal name. Inspect actual registration status and missing fields. HTTP success or a provider `VERIFIED` label does not mean the returned business is active, correctly matched or approved by SIWIT.
4. Store the check separately from organisation approval. Outcomes include not requested, pending, matched active, matched inactive, not found, mismatch, inconclusive and provider error.
5. Platform admin assesses registry evidence, representative authority and physical training site, then records an evidence-backed decision using Pending/Returned/Verified/Rejected/Suspended. Owners cannot self-approve.
6. After approval, the director explicitly accepts personal supervision or invites a named supervisor. Existing site-scoped grants, student consent and dated assignments remain required. Registry lookup creates no roles, assignments or signatures.

Use precise labels: **Registration checked**, **Representative verified**, **Training site approved**. These are not ITF endorsement or approval.

Provider errors and not-found results enter retry/manual review, never automatic approval or fraud rejection. An outage must not silently revoke unrelated existing placements. Organisations without a CAC number or using another registration route need alternative evidence and an explicit eligibility decision under applicable school/programme rules; never label them CAC verified. The wider proposal to relax website/business-mailbox requirements remains a separate policy decision. Selecting Prembly alone does not approve those evidence-tier changes.

## Persistence, privacy and request safety

Reuse existing organisation-verification/audit structures where suitable. Persist check attempts with organisation/application ID and revision, requester, Basic/Advanced tier, entity type/number, request fingerprint, provider reference, timestamps, normalized outcome, matched name/status and safe error category. Persist admin decisions separately with reviewer, evidence references, reason and review time.

Keep evidence private and access-scoped. Retain only fields needed to support the decision; document retention/deletion periods. If raw responses are necessary, restrict and time-limit them. Never expose secrets or full director/provider data in browser bundles or ordinary logs. Applicants see their own status and correction requests; schools/supervisors receive only appropriate summaries. Detailed evidence requires explicit platform-review permission.

Bind results to the application revision: an old response cannot validate newly changed identity details. Handle partial, ambiguous and multiple matches explicitly. Deduplicate in-flight/repeated requests and limit retries/spend. Do not assume provider idempotency or refunds; reconcile an uncertain attempt where possible before retrying a potentially chargeable lookup. Preserve attempt history and verification provenance.

## Cost and procurement gates

No current per-check rate, minimum funding, failed-request policy, approval time, rate limit or SLA has been verified. Do not add an invented Prembly fee to fixed hosting totals or reuse historical pricing as current.

Confirm Basic/Advanced prices, taxes, subscriptions/minimum funding, charges for failed/not-found/retried requests, supported entity types and recent registrations, data freshness, sandbox access, SIWIT-specific onboarding documents, support/outage handling and contractual data-use/retention terms.

Budget `billable Basic attempts × Basic rate + billable Advanced attempts × Advanced rate + applicable fixed fees/taxes`, plus review labour. Count business/check events, not student attachments. Reuse still-valid verification under the agreed review policy; material identity/ownership/site changes trigger review. Set monthly spend limits and track cost per completed business onboarding.

## Rollout and acceptance

1. **Plan:** provider selected and boundaries documented; no runtime integration claimed.
2. **Sandbox:** server adapter, private check records, admin review/status UI, fixtures and permission checks.
3. **Controlled live trial:** after vendor/account approval, commercial confirmation and authorised test spending/data use. Check representative entity types against source evidence and measure accuracy, missing fields, latency, failures and actual charges.
4. **Pilot:** enable approved onboarding with budget controls, manual review, support and evidence retention. Review results before expanding volume.

Test active/inactive entities, wrong type/number/name, multiple matches, missing fields, not found, malformed responses, auth failure, timeout/rate limits, duplicate attempts, stale application revisions and cross-organisation access. Verify that lookup success cannot approve an organisation, grant supervisor access, accept a student or sign records. Test evidence restrictions, manual review, suspension and secret/log handling. Preserve existing student-consent, assignment and historical-signature regressions. Report fixture/sandbox results separately from live-provider verification.

## Sources checked 19 October 2026

- [Basic API reference](https://docs.prembly.com/reference/basic-cac-1) and [response guide](https://docs.prembly.com/docs/basic-cac-copy).
- [Advanced API reference](https://docs.prembly.com/reference/advance-cac-1) and [response guide](https://docs.prembly.com/docs/advance-cac-copy).
- [Provider onboarding guidance](https://blog.prembly.com/nigerias-updated-data-privacy-laws-everything-you-need/): confirm requirements for SIWIT directly; this is not a determination of SIWIT's legal obligations.
- [Dashboard pricing guidance](https://blog.prembly.com/recent-background-checks/): obtain current rates rather than assuming public example prices.
