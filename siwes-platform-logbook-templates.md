# Institution-specific logbook formats

Status: future multi-institution requirement. The current browser demo has one Caritas University print format based on `Logbook formart.pdf`. It does not let institutions publish templates yet.

## Product rule

Each verified institution may keep the SIWIT standard logbook format or choose its own format. A custom format belongs to that institution and must never appear in another institution's student account or export. Caritas's supplied format is a Caritas demo template, not the nationwide default.

The institution owner, or a staff member explicitly given template-management access, can submit a sample blank form and configure the corresponding typed template. The school reviews a populated preview using fictional data before its owner publishes it. Uploading a sample does not automatically make it the live form. The platform admin can help transcribe and validate a form, but cannot silently replace an institution's published version.

## Template contents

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

## Current prototype boundary

The Caritas format is still hard-coded in the browser prototype. Institution template upload, preview, publishing, migration, private storage and server-generated PDF versions need the later backend. Until another school supplies and approves its own blank format, do not claim that the app already supports that school's logbook.
