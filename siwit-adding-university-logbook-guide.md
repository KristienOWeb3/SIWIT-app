# Adding University-Specific Logbook Templates in SIWIT

This guide outlines the standard operating procedure and technical workflow for onboarding, transcribing, implementing, and publishing university-specific logbook templates within the SIWIT platform.

---

## 1. Architecture Overview

SIWIT separates **common industrial training data** (entries, attendance, evidence, supervision reviews, and cryptographic sign-offs) from **institution-specific document presentation** (covers, instructions, page ordering, attendance layouts, assessment rubrics, and ITF stamp sections).

```
┌────────────────────────────────────────────────────────┐
│           SIWIT Common Training Data Model             │
│ (Daily Entries · Attendance Claims · Sign-offs · Placement)│
└───────────────────────────┬────────────────────────────┘
                            │
               ┌────────────┴────────────┐
               ▼                         ▼
   ┌───────────────────────┐ ┌───────────────────────┐
   │ Caritas University V1 │ │ Apex Tech V1 Bento   │  ... (Other Schools)
   │ (16-Page Scanned Fit) │ │ (Sprint Reviews &    │
   │ tmpl-caritas-v1       │ │  Letter Grades)      │
   └───────────────────────┘ └───────────────────────┘
```

### Core Invariants

1. **Student Identity Protection**: Student full name and matriculation number are immutable in all templates. Templates never provide an alternative identity-editing path.
2. **Tenant Isolation**: A university's branding, custom colors, motto, and layout belong strictly to that institution. They never leak into another school's document or the neutral SIWIT Standard fallback (`tmpl-siwit-standard-v1`).
3. **Immutable Version Pinning**: When a student's training record or placement is initiated, their assigned template version is pinned (`pinnedTemplateId`, `pinnedTemplateVersion`). Updates to an institution's default template apply to new intakes; historical or signed records remain unaltered.
4. **Draft-Ready Guard**: A raw PDF or scan upload produces a draft in `source_uploaded` / `renderer_not_implemented` status. A template **cannot be published** until an audited code renderer is registered (`draft_ready`).

---

## 2. Step-by-Step Implementation Workflow

### Step 1: Scan Inventory & Field Mapping

1. Obtain official, blank scanned logbook PDF or high-resolution page images from the institution (e.g. `Logbook formart.pdf`).
2. Verify that the scan contains **no pre-filled student data, signatures, or live stamps**. Sample completed records must never be published as template baselines.
3. Inventory all structural sections and record the page mapping:
   - **Cover & Title Page**: Institution name, faculty/directorate, postal box, logo, motto.
   - **Student Particulars**: Photo box, matriculation ID, academic level, course of study.
   - **Workplace Profile**: Establishment name, location/address, declared capacity, industry supervisor name and role.
   - **Organization Chart**: Dedicated sketching area or diagram container.
   - **Attendance Register**: Week count (e.g. 15, 24, 30 weeks), column layout (single vs. two-column), day indicators, supervisor stamp boxes.
   - **Assessment Sheet / Rubric**: Grouped criteria, individual maximum marks, total scale (e.g. /100), rating bands (e.g. Distinction/Credit/Pass/Poor or Grade A/B/C/F), supervisor sign-off area.
   - **Weekly Progress Pages**: Daily activity lines (Mon–Sat), sketching/diagram page, student signature, industry supervisor weekly remarks and dated sign-off.
   - **Institutional Visits**: Visiting faculty supervisor visits (1st, 2nd, 3rd), observation remarks, visit dates, faculty signatures.
   - **ITF Official Review**: Industrial Training Fund supervisory comments and stamp box.
   - **Official Directory**: Reference list of national ITF area offices (if required by school format).

---

### Step 2: Implement the React Renderer Component

Create a new component under `siwes-platform/components/templates/<school-slug>-logbook.tsx`.

The component must implement `LogbookRendererProps`:

```tsx
import type { LogbookRendererProps } from "./template-types";
import { formatLogbookDate, LogbookLine, LogbookSignature } from "./template-types";

export default function MyUniversityLogbook({
  state,
  workplace,
  evidence,
  studentPhoto,
  institutionLogo,
  role,
  readonly = false,
  template,
}: LogbookRendererProps) {
  // 1. Maintain template-specific local extras in localStorage
  // 2. Wrap each physical page in <article className="logbook-page">
  // 3. Keep student name and matriculation number strictly read-only
  // 4. Ensure print CSS pagination styles are clean
}
```

#### Checklist for Renderer Code:
- Use standard A4 page containers with `.logbook-page`.
- Ensure multi-page weekly logs paginate without overlapping or clipped content.
- Map dated weekly entries directly from `state.entries` and `state.weeklyReviews`.
- Missing signatures, observations, or marks must render as clean blanks or explicit placeholders (do not fabricate dates or signers).
- Provide interactive modals/inputs only when `readonly === false`. When printing or exporting (`readonly === true`), render pure clean text and captured signatures.

---

### Step 3: Register the Renderer Key

1. In `siwes-platform/lib/template-registry.ts`:
   - Define the template metadata definition:
     ```ts
     export const MY_UNI_V1_TEMPLATE: TemplateDefinition = {
       id: "tmpl-myuni-v1",
       institutionId: "myuni-id",
       name: "My University Official SIWES Logbook",
       version: 1,
       schemaVersion: 1,
       rendererKey: "myuni-renderer",
       status: "published",
       approvalStatus: "platform_published",
       branding: {
         institutionName: "My University",
         primaryColor: "#004080",
       },
       sections: [ ... ],
       assessmentConfig: { ... },
       supportedPaper: ["A4"],
     };
     ```
   - Add it to `BUILTIN_TEMPLATES`.
   - Register the component with `registerTemplateRenderer("myuni-renderer", MyUniversityLogbook)`.

2. In `siwes-platform/app/logbook-document.tsx`:
   - Import `MyUniversityLogbook`.
   - Ensure the renderer is registered on mount:
     ```ts
     registerTemplateRenderer("myuni-renderer", MyUniversityLogbook);
     ```

---

### Step 4: Admin Scan Upload & Reference Attachment

In the SIWIT Platform Admin Console (`/admin` -> **University Templates** tab):
1. Select the target institution from the verified institutions list.
2. Under **Upload Reference Blank Scan**, upload the validated PDF, JPG, or PNG file (file size limit: 50MB).
3. The system creates a new template record in `source_uploaded` status, recording the file reference, file size, uploader identity, and timestamp in the immutable audit log.

---

### Step 5: Connect Registered Renderer to Draft

In the Admin Console:
1. Select the draft template.
2. In the **Connect Registered Code Renderer** dropdown, pick the registered renderer key (e.g. `myuni-renderer`).
3. Submitting promotes the draft status from `source_uploaded` to `draft_ready`.

---

### Step 6: Preview with Fictional Test Data

Before publishing, verify the rendered document:
1. Click **Preview Blank Layout** in either the Admin Console or the School Owner Dashboard.
2. Inspect:
   - Cover and title page typography.
   - Correct student particulars layout with passport photo placement.
   - Attendance register grid columns and header labels.
   - Assessment sheet scoring rubric and rating bands.
   - Sample weekly activity pages with simulated evidence photos.
   - Clean page breaks without text truncation.

---

### Step 7: Publishing the Template

Publishing can be authorized through two paths:
1. **Platform Admin Assisted Onboarding**:
   - Platform Verification Admin publishes the draft.
   - Approval status is set to `platform_published`.
2. **School-Owner Approval**:
   - Institution Owner reviews and publishes the draft.
   - Approval status is set to `school_approved`.
   - Requires active institution entitlement (`checkInstitutionEntitlementAccess`).

*Ordinary Template Editors and Reviewers cannot publish.*

---

### Step 8: Assign as Default & Student Pinning

1. Once published, click **★ Set as Assigned Default** in the Admin Console or Institution Dashboard.
2. New student intake records added to the institution will automatically inherit the assigned template ID and version.
3. If existing in-progress students (without sign-offs) need to be upgraded to the new template, use the **Migrate Student Record** tool:
   - Specify the student's email, target template, and migration reason.
   - **Safety Guard**: Students with already-signed weekly reviews or completed final evaluations cannot be migrated, protecting historical record integrity.

---

## 3. Automated Verification Checklist

Always run the full verification pipeline before submitting changes:

```bash
# 1. Run unit and isolation tests
npx vitest run lib/template-registry.test.ts

# 2. Run end-to-end integration scenario tests
npx vitest run lib/template-integration-journeys.test.ts

# 3. Run full regression suite (247+ tests)
npx vitest run

# 4. Verify TypeScript type safety
npm run typecheck

# 5. Verify Next.js production build and static page generation
npm run build
```

---

## 4. Troubleshooting & Common Pitfalls

| Issue | Cause | Resolution |
| :--- | :--- | :--- |
| **"Cannot publish template: template must have a registered renderer connected"** | Template status is still `source_uploaded`. | Register the code renderer via `registerTemplateRendererToDraft` before attempting publication. |
| **"Permission denied to publish template"** | User does not have `platform_admin` role or `template_publish` capability, or institution entitlement has lapsed. | Authenticate as `admin@siwit.test` or verified Institution Owner with an active subscription. |
| **"Cannot migrate template: student logbook has already been signed"** | A supervisor or institution officer has signed one or more weekly logs. | Completed/signed logbooks cannot be mutated. The student must complete their current placement on their pinned template version. |
| **Caritas branding appearing on generic school logbooks** | Renderer hardcoding or missing template fallback resolution. | Use `resolveInstitutionTemplate(...)`. Ensure non-Caritas schools fall back cleanly to `SIWIT_STANDARD_V1_TEMPLATE`. |
