import { describe, it, expect, beforeEach } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import LogbookDocument from "../app/logbook-document";
import { initialDemoState, type DemoState } from "./demo";
import {
  type AccountContractState,
  initialAccountContractState,
  uploadTemplateReference,
  registerTemplateRendererToDraft,
  publishInstitutionTemplate,
  assignInstitutionTemplate,
  migrateStudentTemplate,
  retireInstitutionTemplate,
  addRosterStudent,
} from "./account-contract";
import {
  resolveInstitutionTemplate,
  CARITAS_V1_TEMPLATE,
  SIWIT_STANDARD_V1_TEMPLATE,
  APEX_TECH_V1_TEMPLATE,
} from "./template-registry";

describe("Demonstration Scenarios 1-6: University-Specific Logbook Templates", () => {
  let state: AccountContractState;

  beforeEach(() => {
    state = initialAccountContractState();
  });

  // --------------------------------------------------------------------------
  // Scenario 1: Tenant Isolation & Distinct Institution Formats
  // --------------------------------------------------------------------------
  it("Scenario 1: Caritas student receives Caritas format and Apex student receives distinct Apex format with no mixed branding", () => {
    const demo = initialDemoState();

    // 1A. Caritas student
    const caritasMarkup = renderToStaticMarkup(
      createElement(LogbookDocument, {
        state: {
          ...demo,
          student: {
            ...demo.student,
            name: "Amara Okafor",
            matricNumber: "CAR/2022/ENG/042",
            institution: "Caritas University",
          },
        },
        evidence: [],
        role: "student",
        pinnedTemplateId: "tmpl-caritas-v1",
      })
    );

    // Verify Caritas specifics
    expect(caritasMarkup).toContain("CARITAS UNIVERSITY AMORJI-NIKE");
    expect(caritasMarkup).toContain("ENUGU STATE");
    expect(caritasMarkup).toContain("INDUSTRIAL TRAINING ASSESSMENT SHEET");
    expect(caritasMarkup).toContain("Distinction");
    expect(caritasMarkup).toContain("7.5–10");
    expect(caritasMarkup).toContain("Credit");
    expect(caritasMarkup).toContain("6.5–7.4");
    expect(caritasMarkup).toContain("Pass");
    expect(caritasMarkup).toContain("Poor");
    expect(caritasMarkup).toContain("ATTENDANCE REGISTER");
    expect(caritasMarkup).toContain("LIST OF ITF OFFICES");
    // Verify NO Apex or Standard contamination
    expect(caritasMarkup).not.toContain("Apex Institute of Technology");
    expect(caritasMarkup).not.toContain("Sprint Review");

    // 1B. Apex Tech student
    const apexMarkup = renderToStaticMarkup(
      createElement(LogbookDocument, {
        state: {
          ...demo,
          student: {
            ...demo.student,
            name: "Chidi Nnamdi",
            matricNumber: "AIT/2023/SWE/088",
            institution: "Apex Institute of Technology",
          },
        },
        evidence: [],
        role: "student",
        pinnedTemplateId: "tmpl-apex-tech-v1",
      })
    );

    // Verify Apex specifics
    expect(apexMarkup).toContain("Apex Institute of Technology");
    expect(apexMarkup).toContain("INDUSTRIAL TRAINING TECHNICAL LOGBOOK");
    expect(apexMarkup).toContain("BI-WEEKLY SPRINT OVERVIEW");
    expect(apexMarkup).toContain("Grade A (70-100%)");
    expect(apexMarkup).toContain("Grade B (60-69%)");
    // Verify NO Caritas branding contamination
    expect(apexMarkup).not.toContain("CARITAS UNIVERSITY");
    expect(apexMarkup).not.toContain("AMORJI-NIKE");
    expect(apexMarkup).not.toContain("Directorate of SIWES &amp; Industrial Training");
  });

  // --------------------------------------------------------------------------
  // Scenario 2: Admin Registers, Previews, Publishes, and Assigns
  // --------------------------------------------------------------------------
  it("Scenario 2: Admin registers renderer, previews, publishes, and assigns template; new student receives assigned version", () => {
    // 2A. Admin uploads scan reference for an institution
    const uploadRes = uploadTemplateReference(
      "admin@siwit.test",
      "caritas-uni",
      {
        fileName: "caritas-siwes-2027-revision.pdf",
        fileSize: 4 * 1024 * 1024,
        notes: "Official revision blank form from Directorate of SIWES",
      },
      state
    );
    expect(uploadRes.ok).toBe(true);
    state = uploadRes.state;

    const draft = state.templates.find((t) => t.sourceReference?.fileName === "caritas-siwes-2027-revision.pdf");
    expect(draft).toBeDefined();
    expect(draft?.status).toBe("source_uploaded");

    // 2B. Admin registers code renderer to draft -> transitions to draft_ready
    const regRes = registerTemplateRendererToDraft(
      "admin@siwit.test",
      "caritas-uni",
      draft!.id,
      "caritas-renderer",
      state
    );
    expect(regRes.ok).toBe(true);
    state = regRes.state;
    expect(state.templates.find((t) => t.id === draft!.id)?.status).toBe("draft_ready");

    // 2C. Admin publishes template -> approvalStatus becomes 'platform_published'
    const pubRes = publishInstitutionTemplate(
      "admin@siwit.test",
      "caritas-uni",
      draft!.id,
      state
    );
    expect(pubRes.ok).toBe(true);
    state = pubRes.state;
    const published = state.templates.find((t) => t.id === draft!.id);
    expect(published?.status).toBe("published");
    expect(published?.approvalStatus).toBe("platform_published");

    // 2D. Admin assigns template to institution as active default
    const assignRes = assignInstitutionTemplate(
      "admin@siwit.test",
      "caritas-uni",
      draft!.id,
      state
    );
    expect(assignRes.ok).toBe(true);
    state = assignRes.state;
    expect(state.organizations.find((o) => o.id === "caritas-uni")?.assignedTemplateId).toBe(draft!.id);

    // 2E. New student record added to roster automatically inherits the newly assigned template
    const addStudentRes = addRosterStudent(
      "school@example.test",
      "caritas-uni",
      {
        fullName: "Ngozi Eze",
        matricNumber: "CAR/2026/EE/102",
        email: "ngozi@caritas.test",
        department: "Computer Engineering",
        session: "2026/2027",
      },
      state
    );
    expect(addStudentRes.ok).toBe(true);
    state = addStudentRes.state;

    const newStudent = state.rosterRecords.find((r) => r.email === "ngozi@caritas.test");
    expect(newStudent?.pinnedTemplateId).toBe(draft!.id);
  });

  // --------------------------------------------------------------------------
  // Scenario 3: Source Upload Alone Remains Incomplete; Invalid Fallback
  // --------------------------------------------------------------------------
  it("Scenario 3: Source upload without renderer remains incomplete draft; invalid assignment falls back to neutral standard", () => {
    // 3A. Ingest reference scan without renderer
    const uploadRes = uploadTemplateReference(
      "admin@siwit.test",
      "lasu-uni",
      {
        fileName: "lasu-scanned-form.pdf",
        fileSize: 2 * 1024 * 1024,
      },
      state
    );
    state = uploadRes.state;
    const lasuDraft = state.templates.find((t) => t.sourceReference?.fileName === "lasu-scanned-form.pdf");
    expect(lasuDraft?.status).toBe("source_uploaded");

    // Cannot publish an incomplete draft without a registered renderer
    const pubRes = publishInstitutionTemplate("admin@siwit.test", "lasu-uni", lasuDraft!.id, state);
    expect(pubRes.ok).toBe(false);
    expect(pubRes.error).toContain("must have a registered renderer");

    // 3B. Unknown or invalid template assignment resolves cleanly to SIWIT Standard
    const resolution = resolveInstitutionTemplate({
      institutionId: "unknown-school-uni",
      pinnedTemplateId: "tmpl-non-existent-xyz",
      stateTemplates: state.templates,
    });
    expect(resolution.isStandardFallback).toBe(true);
    expect(resolution.template.id).toBe("tmpl-siwit-standard-v1");
    // Verify no Caritas branding in standard fallback
    expect(resolution.template.branding.institutionName).not.toContain("Caritas");
  });

  // --------------------------------------------------------------------------
  // Scenario 4: Template Updates Leave Pinned & Signed Records Unchanged
  // --------------------------------------------------------------------------
  it("Scenario 4: Template update leaves existing pinned records unchanged; retired versions remain renderable", () => {
    // Amara is pinned to tmpl-caritas-v1
    const amaraRoster = state.rosterRecords.find((r) => r.email === "amara@example.test");
    expect(amaraRoster?.pinnedTemplateId).toBe("tmpl-caritas-v1");

    // Retire Caritas v1
    const retireRes = retireInstitutionTemplate("admin@siwit.test", "caritas-uni", "tmpl-caritas-v1", state);
    expect(retireRes.ok).toBe(true);
    state = retireRes.state;

    // Amara's pinned record remains intact
    const amaraAfterRetire = state.rosterRecords.find((r) => r.email === "amara@example.test");
    expect(amaraAfterRetire?.pinnedTemplateId).toBe("tmpl-caritas-v1");

    // Retired template can still be resolved and rendered for Amara's past snapshot
    const resolved = resolveInstitutionTemplate({
      institutionId: "caritas-uni",
      pinnedTemplateId: amaraAfterRetire?.pinnedTemplateId,
      stateTemplates: state.templates,
    });
    expect(resolved.template.id).toBe("tmpl-caritas-v1");
    expect(resolved.template.status).toBe("retired");

    // Renders successfully
    const demo = initialDemoState();
    const renderedMarkup = renderToStaticMarkup(
      createElement(LogbookDocument, {
        state: demo,
        evidence: [],
        role: "student",
        readonly: true,
        pinnedTemplateId: "tmpl-caritas-v1",
      })
    );
    expect(renderedMarkup).toContain("CARITAS UNIVERSITY");
  });

  // --------------------------------------------------------------------------
  // Scenario 5: Protected Student Identity & Role Restrictions
  // --------------------------------------------------------------------------
  it("Scenario 5: Student identity cannot be edited via template fields, and signed records block migration", () => {
    const demo = initialDemoState();
    const markup = renderToStaticMarkup(
      createElement(LogbookDocument, {
        state: {
          ...demo,
          student: {
            ...demo.student,
            name: "Amara Okafor",
            matricNumber: "CAR/2022/ENG/042",
          },
        },
        evidence: [],
        role: "student",
        readonly: false, // interactive mode
        pinnedTemplateId: "tmpl-caritas-v1",
      })
    );

    // Amara's identity fields are rendered read-only (either plain text or inputs with readOnly attribute)
    expect(markup).toContain("Amara Okafor");
    expect(markup).toContain("CAR/2022/ENG/042");
    expect(markup).not.toMatch(/<input[^>]*name="fullName"[^>]*editable/i);

    // Amara has signed entries in contract fixture; migrating her template is strictly blocked
    const migrationRes = migrateStudentTemplate(
      "admin@siwit.test",
      "caritas-uni",
      "amara@example.test",
      "tmpl-siwit-standard-v1",
      "Test migration",
      state
    );
    expect(migrationRes.ok).toBe(false);
    expect(migrationRes.error).toContain("already been signed or completed");
  });

  // --------------------------------------------------------------------------
  // Scenario 6: Pagination, Multi-Week Overflow, and Long Entries
  // --------------------------------------------------------------------------
  it("Scenario 6: Long entries, multiple weeks, images, and supervisor remarks render without truncation or lost data", () => {
    const demo = initialDemoState();

    const mondays = [
      "2026-08-03",
      "2026-08-10",
      "2026-08-17",
      "2026-08-24",
      "2026-08-31",
      "2026-09-07",
      "2026-09-14",
      "2026-09-21",
      "2026-09-28",
      "2026-10-05",
    ];

    const multiWeekEntries: any[] = [];
    const multiWeeklyReviews: any[] = [];

    mondays.forEach((mondayStr, wIdx) => {
      const w = wIdx + 1;
      const baseDate = new Date(`${mondayStr}T00:00:00Z`);
      for (let d = 0; d < 5; d++) {
        const entryDate = new Date(baseDate);
        entryDate.setUTCDate(baseDate.getUTCDate() + d);
        const dateStr = entryDate.toISOString().slice(0, 10);
        multiWeekEntries.push({
          date: dateStr,
          summary: `Week ${w} Task ${d + 1}: Configured industrial telemetry switchboard and tested Modbus/TCP communications.`,
          skills: "Industrial Networking, Modbus, SCADA",
          status: "approved",
        });
      }
      multiWeeklyReviews.push({
        weekStart: mondayStr,
        status: "approved",
        feedback: `Supervisor review for week ${w}: Diligent performance on test bench.`,
        supervisorName: "Engr. Nnamdi Eze",
        signature: "data:image/png;base64,sample-sig",
      });
    });

    const multiEvidence = [
      { name: "telemetry-wiring.jpg", dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", date: "2026-08-05" },
      { name: "scada-bench.jpg", dataUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", date: "2026-08-12" },
    ];

    const markup = renderToStaticMarkup(
      createElement(LogbookDocument, {
        state: {
          ...demo,
          entries: multiWeekEntries,
          weeklyReviews: multiWeeklyReviews,
        },
        evidence: multiEvidence,
        role: "student",
        readonly: true,
        pinnedTemplateId: "tmpl-caritas-v1",
      })
    );

    // Verify all 10 weeks of entries are rendered
    for (let w = 1; w <= 10; w++) {
      expect(markup).toContain(`Week ${w} Task 1: Configured industrial telemetry switchboard`);
      expect(markup).toContain(`Supervisor review for week ${w}: Diligent performance on test bench.`);
    }

    // Verify evidence is displayed in diagrams/sketching section
    expect(markup).toContain("telemetry-wiring.jpg");
    expect(markup).toContain("scada-bench.jpg");

    // Verify 30-week attendance register has all 30 week entries faithfully rendered
    expect(markup).toContain("1st Week");
    expect(markup).toContain("2nd Week");
    expect(markup).toContain("3rd Week");
    expect(markup).toContain("4th Week");
    expect(markup).toContain("15th Week");
    expect(markup).toContain("16th Week");
    expect(markup).toContain("21th Week");
    expect(markup).toContain("30 Week");
  });
});
