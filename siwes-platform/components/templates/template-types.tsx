"use client";

import React, { type ReactNode } from "react";
import type { DemoState, DemoWorkplace } from "../../lib/demo";
import type { TemplateDefinition } from "../../lib/template-registry";

export interface LogbookRendererProps {
  state: DemoState;
  workplace?: DemoWorkplace;
  evidence: { name: string; dataUrl: string; date?: string }[];
  studentPhoto?: string;
  institutionLogo?: string;
  role: "student" | "supervisor" | "institution";
  readonly?: boolean;
  template?: TemplateDefinition;
}

export type LogbookVisit = {
  name: string;
  date: string;
  comment: string;
  signature: string;
};

export const blankLogbookVisit = (): LogbookVisit => ({
  name: "",
  date: "",
  comment: "",
  signature: "",
});

export function formatLogbookDate(date?: string): string {
  if (!date) return "";
  const day = date.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  const value = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(value.getTime()) || value.toISOString().slice(0, 10) !== day) return "";
  return value.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function LogbookLine({
  label,
  value,
  className,
  style,
}: {
  label: string;
  value?: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={`logbook-line ${className ?? ""}`.trim()} style={style}>
      <span>{label}</span>
      <strong>{value || "\u00a0"}</strong>
    </div>
  );
}

export function LogbookSignature({
  src,
  className,
  label,
  style,
}: {
  src?: string;
  className?: string;
  label?: string;
  style?: React.CSSProperties;
}) {
  return src ? (
    <img
      className={`logbook-signature ${className ?? ""}`.trim()}
      src={src}
      alt={label || "Recorded signature"}
      style={style}
    />
  ) : (
    <span className={`logbook-signature-blank ${className ?? ""}`.trim()} style={style} />
  );
}

export function calculateRatingBand(
  score: string | number | undefined,
  max: number
): "Distinction" | "Credit" | "Pass" | "Poor" | "" {
  if (score === undefined || score === "") return "";
  const num = typeof score === "number" ? score : Number(score);
  if (Number.isNaN(num) || max <= 0) return "";
  const scaled = (num * 10) / max;
  return scaled >= 7.5 ? "Distinction" : scaled >= 6.5 ? "Credit" : scaled >= 4.0 ? "Pass" : "Poor";
}
