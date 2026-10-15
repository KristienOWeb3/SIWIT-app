# SIWES public portal review

Reviewed 30 September 2026. Read-only inspection; no forms submitted and no authenticated dashboards accessed. Examined all distinct public page routes linked from the home-page navigation and stakeholder links, plus public account recovery. This does not claim inspection of private pages or every unlinked route.

## Coverage

| Public route | Result |
|---|---|
| `/Identity/LandingPage/home` | Student requests, employer requests and role entry points |
| `/Identity/LandingPage/About` | About page; live response had largely empty explanatory sections |
| `/Identity/LandingPage/siwes` | Live response largely empty; search-indexed guidance describes stakeholder roles |
| `/Identity/LandingPage/Resourses` | Public resources and form download controls |
| `/Identity/LandingPage/Instiland` | Institution list, including Caritas and its supervising area office |
| `/Identity/LandingPage/courseland` | Approved disciplines/courses list |
| `/Identity/LandingPage/Empland` | Employer directory; many rows lack branch/contact details |
| `/Identity/LandingPage/contact` | ITF area-office contacts |
| `/Identity/LandingPage/studentmore` | Live explanatory sections empty; search index describes requests and sending logbooks for industry-supervisor approval |
| `/Identity/LandingPage/employermore` | Live explanatory sections empty; search index describes employer supervisor profiling, assignment and logbook approval |
| `/Identity/LandingPage/institutionmore` | Live explanatory sections empty; home describes institution student/master/placement-list functions |
| `/Identity/LandingPage/agenciesmore` | Live explanatory sections empty; home describes approved-list upload |
| `/Identity/LandingPage/studentRequest` | Public student attachment-request form |
| `/Identity/LandingPage/emplyerRequest` | Public employer request with desired course and number of students |
| `/Identity/LandingPage/viewEmployerRequest` | Intake-request list; incomplete, duplicate and apparent testing entries visible |
| `/Identity/LandingPage/viewStudentRequest` | Web reader failed; direct HTTP read succeeded and showed a student-request list; personal details not reproduced here |
| `/Identity/Account/Register` | Student account registration |
| `/Identity/Account/Registeremp` | Employer account and biodata, including RC/ITF number and official/alternate contacts |
| `/Identity/Account/Login` | Login and role-registration links; authenticated functionality not inspected |
| `/Identity/Account/ForgotPassword` | Account recovery form |

## Findings and implications

The portal explicitly supports both student attachment requests and employer requests for students. Its search-indexed employer guidance states that employers profile industry-based supervisors, assign students to them and approve logbooks. This supports student choice followed by employer acceptance and appointment of a named supervisor. It does not prove the existence or shape of a partner API, its authentication, current verification rules or supervisor permission model.

The public employer directory and intake list must not be treated as authoritative supervisor credentials. Their visible data is incomplete and the intake list contains apparent test submissions. A published request is also not evidence that a place is still available. An official integration should expose verified employer identities, authorised contacts/delegations, branch scope, acceptance, supervisor assignment and record freshness separately.

The current SIWIT proposal uses authenticated employer acceptance and named supervisor appointment, with one-time independent platform business verification for the small-business pilot. Missing employers can register a Business; official ITF/API access is optional. Routine school workplace verification is absent, while authority disputes have a controlled exception route. Exact arrival times are removed; submission/review timestamps and attributable signed versions remain.

## Current SIWIT business-staff decision

[The account and access contract](siwit-account-access-contract.md) defines optional district/location/branch units within one business, business-staff roles, explicit subordinate-manager delegation and local supervisor-role grant/removal without per-action owner approval. Local tasks route to scoped managers; owners receive permitted aggregates/escalations. Removing a supervisor role preserves other duties/history. This is SIWIT's product design; inspection of the public SIWES pages did not establish an equivalent hierarchy, permission model or API capability. The route findings above remain historical observations.

## Sources

- Home: https://www.siwes.itf.gov.ng/Identity/LandingPage/home
- Employer guidance: https://www.siwes.itf.gov.ng/Identity/LandingPage/employermore
- Student guidance: https://www.siwes.itf.gov.ng/Identity/LandingPage/studentmore
- Employer request: https://www.siwes.itf.gov.ng/Identity/LandingPage/emplyerRequest
- Employer intake list: https://www.siwes.itf.gov.ng/Identity/LandingPage/viewEmployerRequest
- Employer directory: https://www.siwes.itf.gov.ng/Identity/LandingPage/Empland
- Employer registration: https://www.siwes.itf.gov.ng/Identity/Account/Registeremp

Live and indexed responses differ on several guidance pages. Treat descriptions as published intent, not verification that authenticated workflows or API endpoints currently implement every listed capability.
