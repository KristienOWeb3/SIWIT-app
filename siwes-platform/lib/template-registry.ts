import type React from "react";

export type TemplateLifecycleStatus =
  | "source_uploaded"
  | "renderer_not_implemented"
  | "draft_ready"
  | "published"
  | "retired"
  | "draft"; // For backwards compatibility with initial contract draft state

export type TemplateApprovalStatus =
  | "draft"
  | "school_approved"
  | "platform_published";

export interface AssessmentCriterion {
  id: string;
  label: string;
  maxScore: number;
  group?: string;
}

export interface AssessmentRatingBand {
  label: string;
  minScorePercent: number;
  maxScorePercent: number;
}

export interface AssessmentConfig {
  criteria: AssessmentCriterion[];
  bands: AssessmentRatingBand[];
  maxTotalScore: number;
}

export interface TemplateSection {
  id: string;
  title: string;
  requiredRole?: "student" | "supervisor" | "institution";
  order: number;
}

export interface TemplateBranding {
  institutionName: string;
  shortName?: string;
  logoUrl?: string;
  primaryColor?: string;
  address?: string;
  website?: string;
  motto?: string;
}

export interface TemplateSourceReference {
  fileName: string;
  fileSize: number;
  uploadedAt: string;
  uploadedBy: string;
  notes?: string;
}

export interface TemplateDefinition {
  id: string;
  institutionId: string; // or '*' for generic SIWIT standard
  name: string;
  version: number;
  schemaVersion: number;
  rendererKey: string;
  status: TemplateLifecycleStatus;
  approvalStatus: TemplateApprovalStatus;
  branding: TemplateBranding;
  sections: TemplateSection[];
  assessmentConfig?: AssessmentConfig;
  supportedPaper: string[]; // e.g. ['A4']
  sourceReference?: TemplateSourceReference;
  publisherEmail?: string;
  publishedAt?: string;
  retiredAt?: string;
  notes?: string;
  layout?: Record<string, unknown>; // backwards compatibility with legacy layout
}

/**
 * Global renderer registry mapping rendererKey -> React component
 */
const rendererRegistry = new Map<string, React.ComponentType<any>>();

export function registerTemplateRenderer(key: string, component: React.ComponentType<any>): void {
  rendererRegistry.set(key, component);
}

export function getTemplateRenderer(key: string): React.ComponentType<any> | undefined {
  return rendererRegistry.get(key);
}

export function listRegisteredRendererKeys(): string[] {
  return Array.from(rendererRegistry.keys());
}

export function clearTemplateRenderers(): void {
  rendererRegistry.clear();
}

/**
 * Caritas 10-criteria assessment config faithfully matching 'Logbook formart.pdf'
 * 10 numbered criteria totaling 100 points, with 4 performance rating bands.
 */
export const CARITAS_ASSESSMENT_CONFIG: AssessmentConfig = {
  maxTotalScore: 100,
  bands: [
    { label: "Distinction", minScorePercent: 75, maxScorePercent: 100 },
    { label: "Credit", minScorePercent: 65, maxScorePercent: 74.9 },
    { label: "Pass", minScorePercent: 40, maxScorePercent: 64.9 },
    { label: "Poor", minScorePercent: 0, maxScorePercent: 39.9 },
  ],
  criteria: [
    { id: "attendance", label: "1. Attendance", maxScore: 10 },
    { id: "punctuality", label: "2. Punctuality", maxScore: 10 },
    { id: "output", label: "3. Work Output", maxScore: 10 },
    { id: "quality", label: "4. Quality of Work (Thoroughness, Neatness & Accuracy)", maxScore: 10 },
    { id: "general", label: "5a. Knowledge of Job - General", maxScore: 5, group: "Knowledge of Job" },
    { id: "technical", label: "5b. Knowledge of Job - Technical", maxScore: 5, group: "Knowledge of Job" },
    { id: "learning", label: "6. Willingness to Learn", maxScore: 10 },
    { id: "qualities", label: "7a. Personal Qualities (Appearance, Sociability, Leadership, Integrity)", maxScore: 5, group: "Personal Qualities" },
    { id: "discipline", label: "7b. Discipline", maxScore: 5, group: "Personal Qualities" },
    { id: "cooperation", label: "8. Co-operation (Ability & Willingness to work with associates)", maxScore: 10 },
    { id: "dependability", label: "9. Dependability", maxScore: 10 },
    { id: "initiative", label: "10. Initiative & Earnestness in Seeking increased responsibilities", maxScore: 10 },
  ],
};

/**
 * Built-in Caritas University Template
 */
export const CARITAS_V1_TEMPLATE: TemplateDefinition = {
  id: "tmpl-caritas-v1",
  institutionId: "caritas-uni",
  name: "Caritas University Official SIWES Logbook",
  version: 1,
  schemaVersion: 1,
  rendererKey: "caritas-renderer",
  status: "published",
  approvalStatus: "school_approved",
  branding: {
    institutionName: "Caritas University",
    shortName: "Caritas",
    logoUrl: "/caritas-logbook-cover.jpg",
    primaryColor: "#173237",
    address: "Amorji-Nike, P.M.B. 01839, Enugu, Enugu State",
    website: "https://caritas.edu.ng",
    motto: "Love and Service",
  },
  sections: [
    { id: "caritas_cover", title: "Caritas University Cover", order: 1 },
    { id: "caritas_instructions", title: "The Log Book Instructions", order: 2 },
    { id: "caritas_particulars", title: "Student's Particulars & Passport", requiredRole: "student", order: 3 },
    { id: "caritas_org_profile", title: "Organization Profile & Structure", order: 4 },
    { id: "caritas_attendance", title: "Attendance Register", requiredRole: "supervisor", order: 5 },
    { id: "caritas_assessment", title: "Industrial Training Assessment Sheet (End of Programme Evaluation)", requiredRole: "supervisor", order: 6 },
    { id: "caritas_weekly_chart", title: "Weekly Progress Chart & Sketches", requiredRole: "student", order: 7 },
    { id: "caritas_institution_visits", title: "Institution Supervisor Visits", requiredRole: "institution", order: 8 },
    { id: "caritas_itf", title: "ITF Official Comments", order: 9 },
  ],
  assessmentConfig: CARITAS_ASSESSMENT_CONFIG,
  supportedPaper: ["A4"],
  publisherEmail: "school@example.test",
  publishedAt: "2026-09-02T10:00:00Z",
  layout: { title: "Caritas University SIWES Logbook", sections: ["particulars", "weekly_entries", "sign_offs"] },
};

/**
 * Built-in SIWIT Standard Template (Neutral fallback for any institution)
 */
export const SIWIT_STANDARD_V1_TEMPLATE: TemplateDefinition = {
  id: "tmpl-siwit-standard-v1",
  institutionId: "*",
  name: "SIWIT Standard Industrial Training Logbook",
  version: 1,
  schemaVersion: 1,
  rendererKey: "siwit-standard-renderer",
  status: "published",
  approvalStatus: "platform_published",
  branding: {
    institutionName: "SIWIT Unified Training Platform",
    shortName: "SIWIT Standard",
    primaryColor: "#087C84",
    address: "National Industrial Training Registry, Nigeria",
    website: "https://siwit.ng",
    motto: "Excellence in Industrial Training & Workplace Learning",
  },
  sections: [
    { id: "std_cover", title: "Standard SIWES Cover & Information", order: 1 },
    { id: "std_particulars", title: "Student Particulars", requiredRole: "student", order: 2 },
    { id: "std_workplace", title: "Training Organization Profile", order: 3 },
    { id: "std_attendance", title: "Attendance Register", requiredRole: "supervisor", order: 4 },
    { id: "std_weekly_entries", title: "Weekly Progress Records", requiredRole: "student", order: 5 },
    { id: "std_assessment", title: "End of Programme Assessment", requiredRole: "supervisor", order: 6 },
    { id: "std_supervision_visits", title: "Institutional Supervision Visits", requiredRole: "institution", order: 7 },
  ],
  assessmentConfig: {
    maxTotalScore: 100,
    bands: [
      { label: "Distinction", minScorePercent: 75, maxScorePercent: 100 },
      { label: "Credit", minScorePercent: 65, maxScorePercent: 74.9 },
      { label: "Pass", minScorePercent: 40, maxScorePercent: 64.9 },
      { label: "Fail", minScorePercent: 0, maxScorePercent: 39.9 },
    ],
    criteria: [
      { id: "std_attendance", label: "Attendance & Punctuality", maxScore: 20 },
      { id: "std_practical_skills", label: "Practical Technical Skills", maxScore: 30 },
      { id: "std_initiative", label: "Initiative & Work Attitude", maxScore: 20 },
      { id: "std_quality", label: "Quality of Work Accomplished", maxScore: 20 },
      { id: "std_safety_conduct", label: "Workplace Safety & Conduct", maxScore: 10 },
    ],
  },
  supportedPaper: ["A4"],
  publisherEmail: "admin@siwit.test",
  publishedAt: "2026-09-01T00:00:00Z",
  layout: { title: "SIWIT Standard Industrial Training Logbook", sections: ["particulars", "weekly_entries", "sign_offs"] },
};

/**
 * Built-in Apex Institute of Technology Template (Fictional second institution fixture)
 */
export const APEX_TECH_V1_TEMPLATE: TemplateDefinition = {
  id: "tmpl-apex-tech-v1",
  institutionId: "apex-tech",
  name: "Apex Institute of Technology Practical Training Log",
  version: 1,
  schemaVersion: 1,
  rendererKey: "apex-tech-renderer",
  status: "published",
  approvalStatus: "school_approved",
  branding: {
    institutionName: "Apex Institute of Technology",
    shortName: "Apex Tech",
    primaryColor: "#4F46E5",
    address: "Km 12 Technology Corridor, Lekki-Epe Expressway, Lagos",
    website: "https://apextech.edu.ng",
    motto: "Innovation, Integrity, Impact",
  },
  sections: [
    { id: "apex_cover", title: "Apex Tech Cover & Overview", order: 1 },
    { id: "apex_student", title: "Student Engineering Profile", requiredRole: "student", order: 2 },
    { id: "apex_industry", title: "Host Laboratory & Mentorship Profile", order: 3 },
    { id: "apex_attendance", title: "Attendance & Verification Log", requiredRole: "supervisor", order: 4 },
    { id: "apex_sprints", title: "Weekly Engineering Sprints & Artifacts", requiredRole: "student", order: 5 },
    { id: "apex_evaluation", title: "Industry Mentor Letter-Grade Rubric", requiredRole: "supervisor", order: 6 },
    { id: "apex_faculty_audit", title: "Faculty Liaison Review", requiredRole: "institution", order: 7 },
  ],
  assessmentConfig: {
    maxTotalScore: 100,
    bands: [
      { label: "A - Excellent", minScorePercent: 70, maxScorePercent: 100 },
      { label: "B - Very Good", minScorePercent: 60, maxScorePercent: 69.9 },
      { label: "C - Satisfactory", minScorePercent: 50, maxScorePercent: 59.9 },
      { label: "F - Fail", minScorePercent: 0, maxScorePercent: 49.9 },
    ],
    criteria: [
      { id: "apex_technical", label: "Technical Proficiency & Architecture", maxScore: 25 },
      { id: "apex_problem_solving", label: "Problem Solving & Algorithmic Rigour", maxScore: 25 },
      { id: "apex_collaboration", label: "Teamwork & Technical Communication", maxScore: 20 },
      { id: "apex_documentation", label: "Engineering Documentation & Code Quality", maxScore: 20 },
      { id: "apex_ethics", label: "Professional Ethics & Punctuality", maxScore: 10 },
    ],
  },
  supportedPaper: ["A4"],
  publisherEmail: "apex-owner@example.test",
  publishedAt: "2026-09-02T10:00:00Z",
  layout: { title: "Apex Institute of Technology Practical Training Log", sections: ["particulars", "weekly_entries", "sign_offs"] },
};

export const BUILTIN_TEMPLATES: TemplateDefinition[] = [
  SIWIT_STANDARD_V1_TEMPLATE,
  CARITAS_V1_TEMPLATE,
  APEX_TECH_V1_TEMPLATE,
];

// Compatibility aliases
export const CARITAS_TEMPLATE = CARITAS_V1_TEMPLATE;
export const STANDARD_TEMPLATE = SIWIT_STANDARD_V1_TEMPLATE;
export const APEX_TEMPLATE = APEX_TECH_V1_TEMPLATE;
export const REGISTERED_TEMPLATES = BUILTIN_TEMPLATES;

export interface ResolveTemplateParams {
  institutionId?: string;
  pinnedTemplateId?: string;
  pinnedTemplateVersion?: number;
  stateTemplates?: TemplateDefinition[];
}

export interface ResolveTemplateResult {
  template: TemplateDefinition;
  isStandardFallback: boolean;
}

/**
 * Resolves the appropriate logbook template.
 * Rules:
 * 1. If pinnedTemplateId is provided, look for exact matching template by id (and version if provided).
 *    If pinnedTemplateId is invalid or not found, fall back cleanly to SIWIT Standard.
 * 2. Else if institutionId is provided, find the active published template assigned to that institution.
 * 3. If none found, or institution has no custom template, cleanly fall back to SIWIT_STANDARD_V1_TEMPLATE.
 * 4. NEVER leak Caritas branding to another institution!
 */
export function resolveInstitutionTemplate(params: ResolveTemplateParams): ResolveTemplateResult {
  const allTemplates = params.stateTemplates && params.stateTemplates.length > 0
    ? params.stateTemplates
    : BUILTIN_TEMPLATES;

  // 1. Pinned template lookup
  if (params.pinnedTemplateId) {
    let match: TemplateDefinition | undefined;
    if (params.pinnedTemplateVersion !== undefined) {
      match = allTemplates.find(
        (t) => t.id === params.pinnedTemplateId && t.version === params.pinnedTemplateVersion
      );
    }
    if (!match) {
      match = allTemplates.find((t) => t.id === params.pinnedTemplateId);
    }

    if (match) {
      const isFallback = match.id === SIWIT_STANDARD_V1_TEMPLATE.id || match.institutionId === "*";
      return { template: match, isStandardFallback: isFallback };
    }
    // Invalid or unknown pinnedTemplateId falls back to SIWIT Standard
    return { template: SIWIT_STANDARD_V1_TEMPLATE, isStandardFallback: true };
  }

  // 2. Institution assigned template lookup
  if (params.institutionId) {
    const institutionTemplates = allTemplates.filter(
      (t) => t.institutionId === params.institutionId && t.status === "published"
    );

    if (institutionTemplates.length > 0) {
      const highest = institutionTemplates.sort((a, b) => b.version - a.version)[0];
      return { template: highest, isStandardFallback: false };
    }
  }

  // 3. Clean fallback to SIWIT standard
  const standard = allTemplates.find(
    (t) => (t.institutionId === "*" || t.id === "tmpl-siwit-standard-v1") && t.status === "published"
  ) ?? SIWIT_STANDARD_V1_TEMPLATE;

  return { template: standard, isStandardFallback: true };
}

/**
 * Backwards compatibility helper
 */
export function resolveTemplate(institutionId?: string, templateId?: string): TemplateDefinition {
  return resolveInstitutionTemplate({ institutionId, pinnedTemplateId: templateId }).template;
}
