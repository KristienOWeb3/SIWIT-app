# Institution-specific logbook formats

Status: Fully Implemented with Multi-Institution Registry, Admin & School Publishing, and Immutable Version Pinning.

Export behaviour: Students create daily entries and submit weekly reviews. Workplace supervisors review and add assessments and weekly remarks, with captured signatures and actual dated sign-offs. Weekly records populate the corresponding printed week; a global supervisor signature or generic Saturday date does not substitute for a missing weekly sign-off. The printable document renderer resolves dynamically based on the student's pinned template ID/version or the institution's assigned default. The print layout isolates the logbook from website navigation and headers. Missing historical signatures and review dates remain blank.

## Product rule

Each verified institution may keep the SIWIT Standard logbook format (`tmpl-siwit-standard-v1`) or choose its own school-specific format (e.g., `tmpl-caritas-v1`, `tmpl-apex-tech-v1`). A custom format belongs strictly to that institution and never leaks to another institution's student account or export. Caritas's supplied format is an isolated Caritas template, never a nationwide default.

Templates can be uploaded, configured, previewed, and published through two authorized paths:
1. **School-Owner Publishing**: The institution owner (with active entitlement) can preview and publish drafts, setting approval status to `school_approved`. Template Editors can upload scans and configure drafts, but cannot publish.
2. **Platform-Admin Assisted Publishing**: Authorized Platform Verification Admins (`platform_admin` role) can register code renderers, preview with fictional student data, and publish templates (`approvalStatus: 'platform_published'`) as part of assisted school onboarding, as well as assign them to institutions.

Uploading a blank scan creates a reference draft with status `source_uploaded` and `renderer_not_implemented`. It cannot be published or rendered until an audited code renderer is registered (`draft_ready`).

Use [the account and access contract](siwit-account-access-contract.md) for role/scope enforcement. Institution entitlement lapse blocks operational template changes; owners retain authorized recovery paths. Platform verification admins possess explicit audited template-management capabilities without granting unrestricted access to student records.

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

## Implemented template system architecture

The template system is fully implemented and operational across the SIWIT platform:
- `lib/template-registry.ts`: Typed registry with lifecycle states (`source_uploaded`, `renderer_not_implemented`, `draft_ready`, `published`, `retired`), approval states (`draft`, `school_approved`, `platform_published`), assessment rubrics, section definitions, and tenant-safe resolution helper `resolveInstitutionTemplate(...)`.
- `components/templates/`: Concrete React print renderers:
  - `caritas-logbook.tsx`: Faithful 16-page Caritas University layout (`Logbook formart.pdf`) with red cover, organization chart drawing area, 30-week two-column attendance register, 10-criteria assessment sheet, and 26 ITF area offices.
  - `standard-logbook.tsx`: Neutral SIWIT Standard format with 5-point assessment rubric (100 total points) and dynamic institution branding.
  - `apex-logbook.tsx`: Fictional 2nd-institution fixture ("Apex Institute of Technology") proving complete structural isolation with bi-weekly sprint reviews, 4-domain competency rubric, and letter-grade bands (A/B/C/F).
- `app/logbook-document.tsx`: Polymorphic dispatcher resolving the student's pinned template or school default and rendering the correct component with zero cross-tenant contamination.
- `app/admin/page.tsx` & `components/institution-dashboard.tsx`: UI management for scan upload, renderer registration, preview with fictional data, publication, default assignment, and student migration with protection for signed/completed records.
- Complete developer guide is documented in [`siwit-adding-university-logbook-guide.md`](siwit-adding-university-logbook-guide.md).
