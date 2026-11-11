# Implementation prompt: university-specific logbook templates

Implement university-specific logbook templates in the existing SIWIT application, starting with Caritas University. Complete the implementation and verification, not just a plan or a template-management screen.

## Product outcome

Each university should have a logbook that reflects its own supplied format: branding, wording, sections, page order, tables, assessments and signature areas. SIWIT staff will collect scanned blank logbooks or PDFs from schools and implement faithful digital templates. Platform admins must be able to register, preview, publish and assign these templates to the correct institutions.

For this phase, use code-maintained templates with admin management. Adding a complex university layout through trusted application code is explicitly acceptable. Do not make a drag-and-drop designer or automatic scan-to-production conversion a prerequisite.

Read the workspace instructions, `siwes-platform-logbook-templates.md`, `siwit-account-access-contract.md`, and `siwit-school-student-admin-implementation-prompt.md`, then inspect the current implementation. This request expands the older owner-only publishing policy: authorised platform admins may publish and assign templates as part of assisted school onboarding. Preserve school-owner/template-editor capabilities where appropriate, distinguish actual school approval from platform publication, audit actions and update conflicting documentation. Do not silently replace an existing school's published or assigned version.

## 1. Inspect and reuse existing work

Inspect `siwes-platform/app/logbook-document.tsx`, `lib/logbook.ts`, `lib/account-contract.ts`, student/institution dashboards, print CSS and the database/export paths. The existing `InstitutionTemplate`, draft and publish operations are a starting point; verify whether they actually affect rendering.

The current renderer is Caritas-specific, while draft template metadata does not select the rendered document. Connect the entire path from template registration to the student's actual preview and export. Coordinate with any school/student/admin implementation already in progress and preserve unrelated changes.

## 2. Use scans as reviewed source material

- Start with the supplied Caritas reference `Logbook formart.pdf`. Inspect `logbook (1).pdf` to determine whether it provides additional or duplicate material; do not assume both have identical authority.
- Render and visually inspect the reference pages. Inventory cover, instructions, student particulars, organisation details, repeated weekly pages, visits, assessments and signature/stamp areas. Record page references for field/layout mappings.
- Keep the source PDF or scanned page images associated with the template version. OCR may assist transcription, but manually verify headings, instructions, score ranges, table structure and signer responsibilities. Flag illegible material rather than inventing it.
- A source upload creates a reference/draft, never an automatically approved or published template. Prefer blank forms; filled sample records or signatures must not become reusable template content.
- Support admin reference upload with validated file type/size and access-controlled storage. Never execute uploaded scripts, HTML or template code. Trusted executable layouts enter through reviewed application code and deployment.

## 3. Build a small, extensible template system

- Separate common training records from school-specific presentation. Keep one shared model for students, entries, attendance, evidence, reviews and signatures.
- Use a typed template contract and registry. Include template ID/version, owning institution or explicit generic scope, schema version, renderer key, source references, branding assets, field definitions/mappings, section order, supported paper dimensions, lifecycle status and publication metadata.
- Reuse common document components where layouts genuinely match. Permit school-specific code components where required, without duplicating the entire app or spreading institution-name conditionals through shared logic.
- Treat branding as only one part of a template. Support different labels, sections, repeating tables, grading criteria and score ranges. Template-specific additional values must have stable field IDs, validation, ownership and version-aware storage.
- Templates cannot create permissions. Map field ownership to existing authenticated capabilities and verify those permissions on writes.
- Carry required school-specific fields into the relevant data-entry/review interface and completion validation, not merely into blank export fields. Unsupported official/ITF fields remain blank for the appropriate external process; do not fabricate an online signer role.
- Isolate template styles so switching universities does not leak layout or branding.

## 4. Deliver Caritas first and a neutral fallback

- Move the current Caritas rendering into the first registered Caritas template while preserving verified content and behaviour. Compare it with the supplied scan and correct discrepancies based on evidence.
- Replace hardcoded Caritas branding in shared logbook navigation, preview headings, completion messages and export filenames with the resolved institution/template values. Keep Caritas-specific text within its own template.
- Provide a clearly labelled SIWIT standard format for schools without a custom format. Never substitute Caritas branding for another university.
- Pin the standard version when it is selected. A later custom-template publication must not silently change an existing student's standard-format logbook.
- Include a clearly fictional second-institution fixture with genuinely different section/table/assessment structure to prove extensibility. Do not claim support for a real university whose format has not been supplied and reviewed.

## 5. Provide admin management and reliable selection

- Add a university template area: select institution, attach reference, register/select an available code renderer, configure allowed metadata, preview with fictional data, publish a version and assign it for new records.
- Clearly distinguish “source uploaded”, “renderer not implemented”, “draft ready”, “published” and “retired”. Uploading a PDF alone must not display a usable custom logbook.
- Previews and final documents must use the same rendering/data-mapping pipeline. A renderer registered in code must become selectable without modifying the student dashboard.
- Resolve the correct template from the authenticated student's institution and pinned training/logbook record, never a client-provided school name or the first available template. Enforce institution boundaries on template assets, record data and exports.
- Ordinary students/reviewers cannot publish or assign templates. School template editors remain limited to their authorised institution and draft/preview capabilities; platform admins receive an explicit audited template-management capability, not automatic access to student records.
- Persist reference metadata, publication and assignments. Keep browser-only demo state clearly separate from real management operations.

## 6. Preserve versions, identity and signatures

- Use immutable published versions. Pin a version when a student's logbook/training record is created. New versions apply to new records under an explicit assignment rule.
- In-progress version changes require an explicit migration with field-mapping preview, validation and audit; block silent migrations. Completed/signed records retain their original template and content snapshot. Preserve versions/assets needed to reproduce them.
- Backfill legacy records only where the institution/template relationship is established. Do not label every legacy record Caritas or claim to recover a historical signed snapshot that was never stored; flag ambiguous records for resolution.
- School-provided student names and registration numbers stay read-only to students in every template. Template fields must not provide an alternative identity-edit path.
- Map each entry, attendance record, remark and signature to its actual dated period and authorised signer. Keep missing signatures, assessments and unknown facts blank or clearly incomplete. Do not reuse one global signature across unsigned weeks or invent sign-off dates.
- Preserve earlier signed identity and placement snapshots after school corrections or workplace changes. Layout changes cannot alter past attendance, marks or signatures.
- Industry/supervisor onboarding redesign remains outside this phase. Preserve existing permissions and supervision behaviour while adapting document rendering.

## 7. Verify real documents and the complete workflow

Test template selection/isolation, missing-template fallback, unknown renderer/version errors, field validation, publication permissions, version pinning/migration and protected student identity. Cover existing logbook/signature behaviour with regression tests before extracting the Caritas renderer.

Demonstrate:

1. A Caritas student receives the Caritas template and a student at the fictional second institution receives its distinct format, with no mixed branding or data.
2. An admin registers an implemented renderer, previews and publishes it, and a new eligible record receives the assigned version after reload.
3. Source upload without a renderer remains an incomplete draft. Unknown or invalid assignments do not silently render another school's format.
4. A template update leaves existing pinned and signed records unchanged. A retired version remains renderable for records already assigned to it.
5. Student identity cannot be edited through any template field, and school-specific review fields respect existing role/scope permissions.
6. Long entries, many weeks, images, multiline remarks, missing data and signatures paginate legibly without clipping, duplicated content or lost records.

Generate printable PDFs through the implemented export path, render them to images and visually compare the Caritas output with the supplied reference. Check page size, margins, page breaks, table headings, text size, image/signature placement and the absence of app navigation. Validate that the exported PDF uses the same pinned template as the preview. Inspect the fictional second format as well; do not rely only on JSX snapshots or compilation.

Run the repository's tests, typecheck, build and available lint/static-analysis checks. Verify the admin assignment and student preview/export journey in the browser. Follow the applicable PDF and UI verification instructions.

Deliver working code, required migrations/configuration notes, tests, rendered verification artifacts and a short developer guide explaining exactly how to add another university from its scanned blank logbook: inspect, map, implement/register, validate, preview, publish and assign. Explain which steps need a code deployment and which an admin can perform afterward.

Use the existing stack and avoid new dependencies without explicit authorisation. Report changed files, reused/simplified logic, checks performed and any missing reference or live-service limitation. Do not claim another university's format is supported or approved merely because its name/logo can be changed. Do not deploy or modify live school records as part of verification.
