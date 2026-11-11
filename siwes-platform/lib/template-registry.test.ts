import { describe, expect, it, beforeEach } from "vitest";
import {
  CARITAS_V1_TEMPLATE,
  SIWIT_STANDARD_V1_TEMPLATE,
  APEX_TECH_V1_TEMPLATE,
  BUILTIN_TEMPLATES,
  resolveInstitutionTemplate,
  registerTemplateRenderer,
  getTemplateRenderer,
  listRegisteredRendererKeys,
  clearTemplateRenderers,
  type TemplateDefinition,
} from "./template-registry";
import {
  initialAccountContractState,
  publishInstitutionTemplate,
  uploadTemplateReference,
  registerTemplateRendererToDraft,
  assignInstitutionTemplate,
  migrateStudentTemplate,
  retireInstitutionTemplate,
  addRosterStudent,
  signWeeklyLogbook,
} from "./account-contract";

describe("Template Registry & Contract Engine", () => {
  beforeEach(() => {
    clearTemplateRenderers();
  });

  describe("Built-in Templates & Rubrics", () => {
    it("defines CARITAS_V1_TEMPLATE matching 'Logbook formart.pdf' 10 criteria and 4 rating bands", () => {
      expect(CARITAS_V1_TEMPLATE.id).toBe("tmpl-caritas-v1");
      expect(CARITAS_V1_TEMPLATE.institutionId).toBe("caritas-uni");
      expect(CARITAS_V1_TEMPLATE.rendererKey).toBe("caritas-renderer");
      expect(CARITAS_V1_TEMPLATE.status).toBe("published");
      expect(CARITAS_V1_TEMPLATE.approvalStatus).toBe("school_approved");
      expect(CARITAS_V1_TEMPLATE.branding.institutionName).toContain("Caritas");

      const config = CARITAS_V1_TEMPLATE.assessmentConfig!;
      expect(config).toBeDefined();
      expect(config.maxTotalScore).toBe(100);
      expect(config.bands.map((b) => b.label)).toEqual(["Distinction", "Credit", "Pass", "Poor"]);

      // Verify the 10 criteria sum to 100
      const sum = config.criteria.reduce((acc, c) => acc + c.maxScore, 0);
      expect(sum).toBe(100);
      expect(config.criteria.some((c) => c.id === "attendance" && c.maxScore === 10)).toBe(true);
      expect(config.criteria.some((c) => c.id === "punctuality" && c.maxScore === 10)).toBe(true);
      expect(config.criteria.some((c) => c.group === "Knowledge of Job")).toBe(true);
      expect(config.criteria.some((c) => c.group === "Personal Qualities")).toBe(true);
    });

    it("defines SIWIT_STANDARD_V1_TEMPLATE with neutral platform branding and wildcard institutionId", () => {
      expect(SIWIT_STANDARD_V1_TEMPLATE.id).toBe("tmpl-siwit-standard-v1");
      expect(SIWIT_STANDARD_V1_TEMPLATE.institutionId).toBe("*");
      expect(SIWIT_STANDARD_V1_TEMPLATE.rendererKey).toBe("siwit-standard-renderer");
      expect(SIWIT_STANDARD_V1_TEMPLATE.status).toBe("published");
      expect(SIWIT_STANDARD_V1_TEMPLATE.approvalStatus).toBe("platform_published");
      expect(SIWIT_STANDARD_V1_TEMPLATE.branding.institutionName).toBe("SIWIT Unified Training Platform");
      expect(SIWIT_STANDARD_V1_TEMPLATE.assessmentConfig?.maxTotalScore).toBe(100);
    });

    it("defines APEX_TECH_V1_TEMPLATE as an isolated second-institution fixture with distinct letter-grade rubric", () => {
      expect(APEX_TECH_V1_TEMPLATE.id).toBe("tmpl-apex-tech-v1");
      expect(APEX_TECH_V1_TEMPLATE.institutionId).toBe("apex-tech");
      expect(APEX_TECH_V1_TEMPLATE.rendererKey).toBe("apex-tech-renderer");
      expect(APEX_TECH_V1_TEMPLATE.branding.institutionName).toBe("Apex Institute of Technology");
      expect(APEX_TECH_V1_TEMPLATE.branding.primaryColor).toBe("#4F46E5");

      const config = APEX_TECH_V1_TEMPLATE.assessmentConfig!;
      expect(config.bands.map((b) => b.label)).toEqual([
        "A - Excellent",
        "B - Very Good",
        "C - Satisfactory",
        "F - Fail",
      ]);
      const sum = config.criteria.reduce((acc, c) => acc + c.maxScore, 0);
      expect(sum).toBe(100);
    });
  });

  describe("Renderer Registry Map", () => {
    it("registers and retrieves React components by renderer key", () => {
      const MockCaritasRenderer = () => null;
      const MockApexRenderer = () => null;

      expect(getTemplateRenderer("caritas-renderer")).toBeUndefined();
      expect(listRegisteredRendererKeys()).toEqual([]);

      registerTemplateRenderer("caritas-renderer", MockCaritasRenderer);
      registerTemplateRenderer("apex-tech-renderer", MockApexRenderer);

      expect(getTemplateRenderer("caritas-renderer")).toBe(MockCaritasRenderer);
      expect(getTemplateRenderer("apex-tech-renderer")).toBe(MockApexRenderer);
      expect(listRegisteredRendererKeys()).toEqual(["caritas-renderer", "apex-tech-renderer"]);

      clearTemplateRenderers();
      expect(getTemplateRenderer("caritas-renderer")).toBeUndefined();
      expect(listRegisteredRendererKeys()).toEqual([]);
    });
  });

  describe("Template Resolution & Tenant Isolation", () => {
    it("resolves Caritas template for caritas-uni institution", () => {
      const result = resolveInstitutionTemplate({ institutionId: "caritas-uni" });
      expect(result.template.id).toBe("tmpl-caritas-v1");
      expect(result.template.branding.institutionName).toBe("Caritas University");
      expect(result.isStandardFallback).toBe(false);
    });

    it("resolves Apex Tech template for apex-tech institution", () => {
      const result = resolveInstitutionTemplate({ institutionId: "apex-tech" });
      expect(result.template.id).toBe("tmpl-apex-tech-v1");
      expect(result.template.branding.institutionName).toBe("Apex Institute of Technology");
      expect(result.isStandardFallback).toBe(false);
    });

    it("falls back to SIWIT Standard for institutions without custom templates and NEVER leaks Caritas branding", () => {
      const lasuResult = resolveInstitutionTemplate({ institutionId: "lasu-uni" });
      expect(lasuResult.template.id).toBe("tmpl-siwit-standard-v1");
      expect(lasuResult.isStandardFallback).toBe(true);
      expect(lasuResult.template.branding.institutionName).not.toContain("Caritas");
      expect(lasuResult.template.branding.logoUrl).toBeUndefined();

      const polyResult = resolveInstitutionTemplate({ institutionId: "eastern-poly" });
      expect(polyResult.template.id).toBe("tmpl-siwit-standard-v1");
      expect(polyResult.isStandardFallback).toBe(true);
      expect(polyResult.template.branding.institutionName).not.toContain("Caritas");
    });

    it("resolves exact pinned template by pinnedTemplateId", () => {
      const result = resolveInstitutionTemplate({
        pinnedTemplateId: "tmpl-apex-tech-v1",
        institutionId: "caritas-uni", // Even if institution is Caritas, pinned template takes precedence
      });
      expect(result.template.id).toBe("tmpl-apex-tech-v1");
      expect(result.isStandardFallback).toBe(false);
    });

    it("falls back cleanly to SIWIT Standard when pinnedTemplateId is invalid or unknown", () => {
      const result = resolveInstitutionTemplate({
        pinnedTemplateId: "tmpl-non-existent-999",
      });
      expect(result.template.id).toBe("tmpl-siwit-standard-v1");
      expect(result.isStandardFallback).toBe(true);
      expect(result.template.branding.institutionName).not.toContain("Caritas");
    });

    it("resolves template with specific version when pinnedTemplateVersion is provided", () => {
      const stateTemplates: TemplateDefinition[] = [
        {
          ...CARITAS_V1_TEMPLATE,
          id: "tmpl-caritas-v1",
          version: 1,
        },
        {
          ...CARITAS_V1_TEMPLATE,
          id: "tmpl-caritas-v2",
          version: 2,
          name: "Caritas V2",
        },
      ];

      const resV1 = resolveInstitutionTemplate({
        pinnedTemplateId: "tmpl-caritas-v1",
        pinnedTemplateVersion: 1,
        stateTemplates,
      });
      expect(resV1.template.version).toBe(1);

      const resV2 = resolveInstitutionTemplate({
        pinnedTemplateId: "tmpl-caritas-v2",
        pinnedTemplateVersion: 2,
        stateTemplates,
      });
      expect(resV2.template.name).toBe("Caritas V2");
    });
  });

  describe("Source Reference Upload & Drafting", () => {
    it("validates file format: accepts .pdf, .png, .jpg, .jpeg and rejects unsupported types", () => {
      const state = initialAccountContractState();

      const exeRes = uploadTemplateReference(
        "admin@siwit.test",
        "caritas-uni",
        { fileName: "malicious_script.exe", fileSize: 1024 },
        state
      );
      expect(exeRes.ok).toBe(false);
      expect(exeRes.error).toMatch(/Invalid file format/i);

      const htmlRes = uploadTemplateReference(
        "admin@siwit.test",
        "caritas-uni",
        { fileName: "exploit.html", fileSize: 1024 },
        state
      );
      expect(htmlRes.ok).toBe(false);
      expect(htmlRes.error).toMatch(/Invalid file format/i);

      const pdfRes = uploadTemplateReference(
        "admin@siwit.test",
        "caritas-uni",
        { fileName: "Caritas_Official_Scan.pdf", fileSize: 5 * 1024 * 1024, notes: "Scanned blank form from faculty" },
        state
      );
      expect(pdfRes.ok).toBe(true);
      const draft = (pdfRes.value as TemplateDefinition);
      expect(draft.status).toBe("source_uploaded");
      expect(draft.approvalStatus).toBe("draft");
      expect(draft.sourceReference?.fileName).toBe("Caritas_Official_Scan.pdf");
      expect(draft.sourceReference?.uploadedBy).toBe("admin@siwit.test");
    });

    it("enforces file size upper limit of 50MB", () => {
      const state = initialAccountContractState();

      const tooLarge = uploadTemplateReference(
        "admin@siwit.test",
        "caritas-uni",
        { fileName: "huge_scan.pdf", fileSize: 55 * 1024 * 1024 },
        state
      );
      expect(tooLarge.ok).toBe(false);
      expect(tooLarge.error).toMatch(/exceeds 50MB/i);

      const zeroBytes = uploadTemplateReference(
        "admin@siwit.test",
        "caritas-uni",
        { fileName: "empty.pdf", fileSize: 0 },
        state
      );
      expect(zeroBytes.ok).toBe(false);
      expect(zeroBytes.error).toMatch(/empty|exceeds 50MB/i);
    });

    it("transitions source_uploaded draft to draft_ready when renderer is registered", () => {
      const state = initialAccountContractState();

      const uploadRes = uploadTemplateReference(
        "admin@siwit.test",
        "caritas-uni",
        { fileName: "Caritas_New.pdf", fileSize: 2048 },
        state
      );
      expect(uploadRes.ok).toBe(true);
      const draftId = (uploadRes.value as TemplateDefinition).id;

      const regRes = registerTemplateRendererToDraft(
        "admin@siwit.test",
        "caritas-uni",
        draftId,
        "caritas-v2-renderer",
        uploadRes.state
      );
      expect(regRes.ok).toBe(true);
      const updated = regRes.state.templates.find((t) => t.id === draftId)!;
      expect(updated.status).toBe("draft_ready");
      expect(updated.rendererKey).toBe("caritas-v2-renderer");
      expect(regRes.state.auditLogs[0].action).toBe("REGISTER_TEMPLATE_RENDERER");
    });
  });

  describe("Publication Permissions", () => {
    it("allows Platform Verification Admin to publish template with approvalStatus 'platform_published'", () => {
      const state = initialAccountContractState();
      const uploadRes = uploadTemplateReference(
        "admin@siwit.test",
        "apex-tech",
        { fileName: "Apex_Handbook.pdf", fileSize: 4096 },
        state
      );
      const draftId = (uploadRes.value as TemplateDefinition).id;

      const regRes = registerTemplateRendererToDraft(
        "admin@siwit.test",
        "apex-tech",
        draftId,
        "apex-tech-renderer",
        uploadRes.state
      );
      expect(regRes.ok).toBe(true);

      const pubRes = publishInstitutionTemplate(
        "admin@siwit.test",
        "apex-tech",
        draftId,
        regRes.state
      );
      expect(pubRes.ok).toBe(true);
      const published = pubRes.state.templates.find((t) => t.id === draftId)!;
      expect(published.status).toBe("published");
      expect(published.approvalStatus).toBe("platform_published");
      expect(published.publisherEmail).toBe("admin@siwit.test");
      expect(pubRes.state.auditLogs[0].action).toBe("PUBLISH_TEMPLATE");
    });

    it("allows Institution Owner to publish template with approvalStatus 'school_approved'", () => {
      const state = initialAccountContractState();
      const uploadRes = uploadTemplateReference(
        "admin@siwit.test",
        "caritas-uni",
        { fileName: "Caritas_Official.pdf", fileSize: 4096 },
        state
      );
      const draftId = (uploadRes.value as TemplateDefinition).id;

      const regRes = registerTemplateRendererToDraft(
        "school@example.test",
        "caritas-uni",
        draftId,
        "caritas-renderer",
        uploadRes.state
      );
      expect(regRes.ok).toBe(true);

      // School owner publishes
      const pubRes = publishInstitutionTemplate(
        "school@example.test",
        "caritas-uni",
        draftId,
        regRes.state
      );
      expect(pubRes.ok).toBe(true);
      const published = pubRes.state.templates.find((t) => t.id === draftId)!;
      expect(published.status).toBe("published");
      expect(published.approvalStatus).toBe("school_approved");
      expect(published.publisherEmail).toBe("school@example.test");
    });

    it("DENIES publication to ordinary Template Editor, Reviewer, and Student", () => {
      const state = initialAccountContractState();
      const uploadRes = uploadTemplateReference(
        "admin@siwit.test",
        "caritas-uni",
        { fileName: "Caritas_Draft.pdf", fileSize: 2048 },
        state
      );
      const draftId = (uploadRes.value as TemplateDefinition).id;

      // Template editor cannot publish
      const editorRes = publishInstitutionTemplate(
        "editor@example.test",
        "caritas-uni",
        draftId,
        uploadRes.state
      );
      expect(editorRes.ok).toBe(false);
      expect(editorRes.error).toMatch(/restricted to the Institution Owner|Actor lacks capability|Permission denied/i);

      // Reviewer cannot publish
      const reviewerRes = publishInstitutionTemplate(
        "reviewer@example.test",
        "caritas-uni",
        draftId,
        uploadRes.state
      );
      expect(reviewerRes.ok).toBe(false);
      expect(reviewerRes.error).toMatch(/restricted to the Institution Owner|Actor lacks capability|Permission denied/i);

      // Student cannot publish
      const studentRes = publishInstitutionTemplate(
        "amara@example.test",
        "caritas-uni",
        draftId,
        uploadRes.state
      );
      expect(studentRes.ok).toBe(false);
      expect(studentRes.error).toMatch(/restricted to the Institution Owner|Actor lacks capability|Permission denied/i);
    });

    it("DENIES publication by Institution Owner if institution entitlement has lapsed", () => {
      const state = initialAccountContractState();
      // LASU's entitlement is expired in seed state
      const uploadRes = uploadTemplateReference(
        "admin@siwit.test",
        "lasu-uni",
        { fileName: "Lasu_Draft.pdf", fileSize: 2048 },
        state
      );
      const draftId = (uploadRes.value as TemplateDefinition).id;

      const pubRes = publishInstitutionTemplate(
        "lasu-owner@example.test",
        "lasu-uni",
        draftId,
        uploadRes.state
      );
      expect(pubRes.ok).toBe(false);
      expect(pubRes.error).toMatch(/entitlement has lapsed/i);
    });
  });

  describe("Template Assignment & Version Pinning", () => {
    it("assigns published template to institution for new student records", () => {
      const state = initialAccountContractState();

      // Platform admin assigns template
      const assignRes = assignInstitutionTemplate(
        "admin@siwit.test",
        "caritas-uni",
        "tmpl-caritas-v1",
        state
      );
      expect(assignRes.ok).toBe(true);
      const org = assignRes.state.organizations.find((o) => o.id === "caritas-uni")!;
      expect(org.assignedTemplateId).toBe("tmpl-caritas-v1");
      expect(assignRes.state.auditLogs[0].action).toBe("ASSIGN_INSTITUTION_TEMPLATE");
    });

    it("prevents assigning unpublished templates or templates from other institutions", () => {
      const state = initialAccountContractState();

      // Cannot assign another school's custom template
      const crossAssign = assignInstitutionTemplate(
        "admin@siwit.test",
        "apex-tech",
        "tmpl-caritas-v1", // Caritas belongs to caritas-uni, not apex-tech
        state
      );
      expect(crossAssign.ok).toBe(false);
      expect(crossAssign.error).toMatch(/Cannot assign another institution's custom template/i);

      // Cannot assign unpublished draft
      const uploadRes = uploadTemplateReference(
        "admin@siwit.test",
        "caritas-uni",
        { fileName: "Draft.pdf", fileSize: 1024 },
        state
      );
      const draftId = (uploadRes.value as TemplateDefinition).id;

      const unpubAssign = assignInstitutionTemplate(
        "admin@siwit.test",
        "caritas-uni",
        draftId,
        uploadRes.state
      );
      expect(unpubAssign.ok).toBe(false);
      expect(unpubAssign.error).toMatch(/Cannot assign an unpublished template/i);
    });

    it("ensures new student records inherit assigned template and version pinning", () => {
      const state = initialAccountContractState();

      const newStudentRes = addRosterStudent(
        "roster@example.test",
        "caritas-uni",
        {
          fullName: "Emeka Nwankwo",
          email: "emeka@caritas.test",
          matricNumber: "CARITAS/CE/2026/088",
          department: "Computer Engineering",
          session: "2025/2026",
        },
        state
      );
      expect(newStudentRes.ok).toBe(true);
      const emeka = newStudentRes.state.rosterRecords.find((r) => r.email === "emeka@caritas.test")!;
      expect(emeka.pinnedTemplateId).toBe("tmpl-caritas-v1");
      expect(emeka.pinnedTemplateVersion).toBe(1);
    });

    it("preserves pinned version on existing records when an institution assigns or publishes a new version", () => {
      const state = initialAccountContractState();

      // Amara is currently pinned to version 1 of tmpl-caritas-v1
      const amaraRoster = state.rosterRecords.find((r) => r.email === "amara@example.test")!;
      expect(amaraRoster.pinnedTemplateId).toBe("tmpl-caritas-v1");
      expect(amaraRoster.pinnedTemplateVersion).toBe(1);

      // Upload and publish V2 of Caritas template
      const uploadRes = uploadTemplateReference(
        "admin@siwit.test",
        "caritas-uni",
        { fileName: "Caritas_V2_2027.pdf", fileSize: 1024 },
        state
      );
      const v2DraftId = (uploadRes.value as TemplateDefinition).id;
      const regRes = registerTemplateRendererToDraft(
        "admin@siwit.test",
        "caritas-uni",
        v2DraftId,
        "caritas-renderer",
        uploadRes.state
      );
      expect(regRes.ok).toBe(true);

      const pubRes = publishInstitutionTemplate(
        "school@example.test",
        "caritas-uni",
        v2DraftId,
        regRes.state
      );
      expect(pubRes.ok).toBe(true);

      // Re-assign institution to V2
      const assignRes = assignInstitutionTemplate(
        "school@example.test",
        "caritas-uni",
        v2DraftId,
        pubRes.state
      );
      expect(assignRes.ok).toBe(true);

      // Old student record (Amara) MUST NOT change its pinned template or version!
      const amaraAfter = assignRes.state.rosterRecords.find((r) => r.email === "amara@example.test")!;
      expect(amaraAfter.pinnedTemplateId).toBe("tmpl-caritas-v1");
      expect(amaraAfter.pinnedTemplateVersion).toBe(1);

      // But a newly added student gets V2
      const newStudentRes = addRosterStudent(
        "roster@example.test",
        "caritas-uni",
        {
          fullName: "Kelechi Iheanacho",
          email: "kelechi@caritas.test",
          matricNumber: "CARITAS/CE/2026/099",
          department: "Computer Engineering",
          session: "2025/2026",
        },
        assignRes.state
      );
      expect(newStudentRes.ok).toBe(true);
      const kelechi = newStudentRes.state.rosterRecords.find((r) => r.email === "kelechi@caritas.test")!;
      expect(kelechi.pinnedTemplateId).toBe(v2DraftId);
      expect(kelechi.pinnedTemplateVersion).toBe(2);
    });
  });

  describe("Student Template Migration Guards", () => {
    it("allows migrating in-progress student records without sign-offs and logs audit", () => {
      const state = initialAccountContractState();

      // Add a fresh student with no signoffs
      const studentRes = addRosterStudent(
        "roster@example.test",
        "caritas-uni",
        {
          fullName: "Uche Okoye",
          email: "uche@caritas.test",
          matricNumber: "CARITAS/CE/2026/101",
          department: "Computer Engineering",
          session: "2025/2026",
        },
        state
      );
      expect(studentRes.ok).toBe(true);

      // Migrate Uche to SIWIT Standard
      const migRes = migrateStudentTemplate(
        "school@example.test",
        "caritas-uni",
        "uche@caritas.test",
        "tmpl-siwit-standard-v1",
        "Requested switch to SIWIT nationwide format",
        studentRes.state
      );
      expect(migRes.ok).toBe(true);
      const ucheAfter = migRes.state.rosterRecords.find((r) => r.email === "uche@caritas.test")!;
      expect(ucheAfter.pinnedTemplateId).toBe("tmpl-siwit-standard-v1");
      expect(migRes.state.auditLogs[0].action).toBe("MIGRATE_STUDENT_TEMPLATE");
      expect(migRes.state.auditLogs[0].details.reason).toBe("Requested switch to SIWIT nationwide format");
    });

    it("BLOCKS template migration on completed or signed logbooks", () => {
      const state = initialAccountContractState();

      // Amara already has Week 1 signed in initial seed data!
      expect(state.signOffs.some((s) => s.studentEmail === "amara@example.test")).toBe(true);

      const migRes = migrateStudentTemplate(
        "school@example.test",
        "caritas-uni",
        "amara@example.test",
        "tmpl-siwit-standard-v1",
        "Accidental migration attempt",
        state
      );
      expect(migRes.ok).toBe(false);
      expect(migRes.error).toMatch(/already been signed or completed/i);

      // Ensure Amara's pinned template was NOT modified
      const amara = migRes.state.rosterRecords.find((r) => r.email === "amara@example.test")!;
      expect(amara.pinnedTemplateId).toBe("tmpl-caritas-v1");
    });

    it("BLOCKS migrating student to another school's custom template", () => {
      const state = initialAccountContractState();

      // Tobi is at Caritas with no sign-offs yet
      const migRes = migrateStudentTemplate(
        "school@example.test",
        "caritas-uni",
        "tobi@example.test",
        "tmpl-apex-tech-v1", // Apex Tech template!
        "Invalid migration to foreign school",
        state
      );
      expect(migRes.ok).toBe(false);
      expect(migRes.error).toMatch(/Cannot migrate student to another institution's custom template/i);
    });
  });

  describe("Template Retirement", () => {
    it("retires template without altering existing student records pinned to it", () => {
      const state = initialAccountContractState();

      const retireRes = retireInstitutionTemplate(
        "school@example.test",
        "caritas-uni",
        "tmpl-caritas-v1",
        state
      );
      expect(retireRes.ok).toBe(true);

      const retiredTmpl = retireRes.state.templates.find((t) => t.id === "tmpl-caritas-v1")!;
      expect(retiredTmpl.status).toBe("retired");
      expect(retiredTmpl.retiredAt).toBeDefined();
      expect(retireRes.state.auditLogs[0].action).toBe("RETIRE_TEMPLATE");

      // Amara is still pinned to tmpl-caritas-v1
      const amara = retireRes.state.rosterRecords.find((r) => r.email === "amara@example.test")!;
      expect(amara.pinnedTemplateId).toBe("tmpl-caritas-v1");

      // Resolving Amara's pinned template still returns the retired template faithfully!
      const resolved = resolveInstitutionTemplate({
        pinnedTemplateId: amara.pinnedTemplateId,
        stateTemplates: retireRes.state.templates,
      });
      expect(resolved.template.id).toBe("tmpl-caritas-v1");
      expect(resolved.template.status).toBe("retired");
    });
  });
});
