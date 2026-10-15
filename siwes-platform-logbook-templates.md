# Institution-specific logbook formats

Status: future multi-institution requirement. The current browser demo has one Caritas University print format based on `Logbook formart.pdf`. It does not let institutions publish templates yet.

Current export behaviour: only students create daily entries. Workplace supervisors add assessments and weekly remarks, with a captured signature and the actual date of sign-off. Those weekly values populate the corresponding printed week; a global supervisor signature or Saturday date does not substitute for a missing weekly sign-off. Institutions see completed-only Download report controls on student progress, without separate Logbooks or Final Reports pages. The browser print layout isolates the logbook from all website screens and navigation, and includes each first, second and third institution visit exactly once. Missing historical signatures and review dates remain blank.

## Product rule

Each verified institution may keep the SIWIT standard logbook format or choose its own format. A custom format belongs to that institution and must never appear in another institution's student account or export. Caritas's supplied format is a Caritas demo template, not the nationwide default.

The institution owner, or a staff member explicitly given template-management access, can submit a sample blank form and configure the corresponding typed template. The school reviews a populated preview using fictional data before its owner publishes it. Uploading a sample does not automatically make it the live form. The platform admin can help transcribe and validate a form, but cannot silently replace an institution's published version.

Use [the account and access contract](siwit-account-access-contract.md) for role/scope enforcement: Template Editors draft and preview; the institution owner publishes. Staff Access Manager or Reviewer alone grants no template rights. Removal revokes future editing access while preserving original authorship and published versions. Institution entitlement lapse blocks operational template changes; owners retain only the authorised billing/recovery/revocation paths.

Business staff may manage supervisors through delegated district/location/branch roles, but those permissions do not grant institution-template editing or publishing. Removing only a supervisor role closes affected review/signing assignments while retaining other authorised staff duties; district/branch moves never rewrite prior signer identity, work dates or the student's pinned school-template version.

## Template contents

Pilot prefill follows [the Add supervisee specification](siwit-small-business-supervision-flow.md). The current browser acceptance saves a fictional placement/profile snapshot containing the eligible student, establishment, actual site/address, named supervisor, declared size, training model/activities and agreed period/workdays. The hard-coded Caritas document uses saved establishment, address, supervisor and declared-size values where mapped. Multi-institution pinned-template mapping remains a backend requirement; do not claim every school-specific field is already populated. Employee count, description and chart use only actual supplied facts and remain unresolved when unknown. Later profile edits cannot rewrite signed snapshots. A one-person learning centre may have a truthful simple structure; do not invent staff or an organisation chart. Linking fills no attendance, remarks, signatures, grades, institution visits or ITF fields.

- Institution name and approved logo; cover, headings, fixed school text, page order and A4 layout.
- Required student, course, academic-session, workplace and branch fields.
- Workday calendar, weekly grouping, attendance register and required evidence rules.
- Daily work, diagrams/photos, supervisor remarks, school supervision visits, assessment criteria, score ranges, signature fields and stamp/ITF placeholders where that institution requires them.
- Rules for which fields the student, workplace supervisor and institution staff may complete, and when they become required.
- A clear mapping from each template field to the underlying dated SIWIT record. Unknown facts stay blank; no school text, score, signature or work activity is invented.

The common daily logbook and attendance record remains independent of print layout. Customization changes institution-specific required fields and the rendered form; it does not add school approval to workplace choice or change the student's basic training flow.

## Version and assignment rules

Store templates with institution ID, version, status (draft, published or retired), publisher, publish time and effective academic session/date. Assign a published version to each student's training record when that record starts. The printable logbook, its PDF and any institution report must identify the exact template version used.

Publishing an update applies to new records from its effective date. In-progress records keep their assigned version unless the institution explicitly migrates them after seeing a field-mapping and print preview. Never silently replace a completed or signed logbook. Preserve old templates and rendered exports so an earlier record can be reproduced. Record publication, migration and retirement in the audit log.

If an institution has no published custom template, use a clearly named SIWIT standard format. Do not fall back to Caritas branding or wording.

## Release checks

1. Two institutions can publish different formats, and a student sees only the format assigned by their own institution.
2. Optional customization leaves the standard format available to institutions that do not choose one.
3. A new version does not alter an in-progress, completed or signed record without the explicit migration rule above.
4. Missing required fields are shown before completion and print; existing dated entries and evidence map to the right pages without invented content.
5. Typed preview and final PDF match the institution-approved blank sample, including school-specific scoring and signature fields.
6. Tenant and role checks protect sample files, templates, signatures and exports; signed versions remain auditable.
7. Access Manager alone grants no template-editing rights; a Template Editor cannot publish unless they are the institution owner. A removed Template Editor cannot modify drafts, and removal never erases published versions or author attribution.
8. Business district/location/branch managers cannot edit a school's template through business permissions. Supervisor-role removal or a unit move preserves signed snapshots and pinned template versions while revoking the affected future access.
9. One-time-code acceptance prefills only source-backed student/business/site/supervisor/period facts, preserves declared-size provenance, and leaves missing employee counts and all unsigned fields unresolved. A later profile edit or centre transfer cannot rewrite a previous placement's signed/template snapshot.

## Current prototype boundary

The Caritas format is still hard-coded in the browser prototype, with accepted-placement snapshot values now feeding known fields. Local snapshots and signature/date checks demonstrate the intended rules; editable browser storage supplies no production provenance or private access boundary. Institution template upload, preview, publishing, migration, private storage and server-generated PDF versions need the later backend. Until another school supplies and approves its own blank format, do not claim that the app already supports that school's logbook.
