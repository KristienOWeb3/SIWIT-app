"use client";

import React, { useMemo } from "react";
import type { DemoState, DemoWorkplace } from "../lib/demo";
import {
  resolveInstitutionTemplate,
  getTemplateRenderer,
  registerTemplateRenderer,
} from "../lib/template-registry";
import CaritasLogbook from "../components/templates/caritas-logbook";
import StandardLogbook from "../components/templates/standard-logbook";
import ApexLogbook from "../components/templates/apex-logbook";
import type { LogbookRendererProps } from "../components/templates/template-types";

// Register built-in executable template renderers into the global registry
registerTemplateRenderer("caritas-renderer", CaritasLogbook);
registerTemplateRenderer("caritas-logbook", CaritasLogbook);
registerTemplateRenderer("siwit-standard-renderer", StandardLogbook);
registerTemplateRenderer("standard-logbook", StandardLogbook);
registerTemplateRenderer("apex-tech-renderer", ApexLogbook);
registerTemplateRenderer("apex-logbook", ApexLogbook);

type Image = { name: string; dataUrl: string; date?: string };

export interface LogbookDocumentProps {
  state: DemoState;
  workplace?: DemoWorkplace;
  evidence: Image[];
  studentPhoto?: string;
  institutionLogo?: string;
  role: "student" | "supervisor" | "institution";
  readonly?: boolean;
  templateId?: string;
  pinnedTemplateId?: string;
  pinnedTemplateVersion?: number;
}

/**
 * Polymorphic LogbookDocument component that resolves the correct university template
 * based on the student's institution and pinned record, and dispatches to the
 * appropriate registered template renderer.
 */
export default function LogbookDocument(props: LogbookDocumentProps) {
  const { template } = useMemo(() => {
    // Resolve institution ID from state or known aliases
    const rawInstitution = props.state.student.institution || "";
    const rawLower = rawInstitution.toLowerCase();
    const instId =
      ((props.state.student as Record<string, unknown>).institutionId as string | undefined) ??
      (rawLower.includes("caritas")
        ? "caritas-uni"
        : rawLower.includes("apex")
        ? "apex-tech"
        : rawInstitution || undefined);

    const placementAny = props.state.placement as unknown as Record<string, unknown> | undefined;
    const pinnedId =
      props.pinnedTemplateId ??
      props.templateId ??
      (placementAny?.pinnedTemplateId as string | undefined);

    const pinnedVer =
      props.pinnedTemplateVersion ??
      (placementAny?.pinnedTemplateVersion as
      | number
      | undefined);

    return resolveInstitutionTemplate({
      institutionId: instId,
      pinnedTemplateId: pinnedId,
      pinnedTemplateVersion: pinnedVer,
    });
  }, [props.state.student, props.state.placement, props.templateId]);

  // Lookup executable renderer from registry
  const Renderer = getTemplateRenderer(template.rendererKey);

  if (Renderer) {
    return <Renderer {...props} template={template} />;
  }

  // Explicit component fallbacks
  if (template.rendererKey.includes("caritas") || template.id.includes("caritas")) {
    return <CaritasLogbook {...props} template={template} />;
  }

  if (template.rendererKey.includes("apex") || template.id.includes("apex")) {
    return <ApexLogbook {...props} template={template} />;
  }

  return <StandardLogbook {...props} template={template} />;
}
