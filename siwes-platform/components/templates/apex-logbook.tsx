"use client";

import React, { useEffect, useMemo, useState } from "react";
import SignaturePad from "../../app/signature-pad";
import { mondayOf, scheduledDayCount, workedWeeks, type WorkedWeek } from "../../lib/logbook";
import {
  type LogbookRendererProps,
  type LogbookVisit,
  blankLogbookVisit,
  formatLogbookDate,
  LogbookLine,
  LogbookSignature,
} from "./template-types";

type ApexExtras = {
  studentSignature: string;
  supervisorName: string;
  supervisorRole: string;
  supervisorSignature: string;
  coordinatorName: string;
  coordinatorSignature: string;
  coordinatorVerdict: string;
  coordinatorNotes: string;
  scheduledDays: Record<string, string>;
  sprintGoals: Record<number, string>;
  sprintOutcomes: Record<number, string>;
  ratings: {
    technicalMastery?: string;
    problemSolving?: string;
    projectDelivery?: string;
    professionalism?: string;
  };
  visits: LogbookVisit[];
};

const emptyExtras: ApexExtras = {
  studentSignature: "",
  supervisorName: "",
  supervisorRole: "",
  supervisorSignature: "",
  coordinatorName: "",
  coordinatorSignature: "",
  coordinatorVerdict: "Approved - Full Academic Credit Awarded",
  coordinatorNotes: "",
  scheduledDays: {},
  sprintGoals: {},
  sprintOutcomes: {},
  ratings: {},
  visits: [blankLogbookVisit(), blankLogbookVisit(), blankLogbookVisit()],
};

const storageKey = "siwit-apex-logbook-v1";

const apexRubric = [
  {
    key: "technicalMastery" as const,
    title: "Domain 1: Technical Mastery & Architecture",
    description: "Proficiency with modern frameworks, design patterns, systems engineering and code cleanliness",
    max: 25,
  },
  {
    key: "problemSolving" as const,
    title: "Domain 2: Problem Solving & Innovation",
    description: "Ability to debug complex edge cases, propose architectural solutions and research novel tools",
    max: 25,
  },
  {
    key: "projectDelivery" as const,
    title: "Domain 3: Project Delivery & Engineering Quality",
    description: "Timely shipping of sprint milestones, documentation, testing discipline and production rigor",
    max: 25,
  },
  {
    key: "professionalism" as const,
    title: "Domain 4: Professionalism & Agile Collaboration",
    description: "Punctuality, scrum standup engagement, cross-functional communication and adherence to ethics",
    max: 25,
  },
];

function calculateApexGrade(score: number): { letter: "Grade A" | "Grade B" | "Grade C" | "Grade F"; label: string; color: string } {
  if (score >= 70) return { letter: "Grade A", label: "Grade A: 70–100% (Distinction / Outstanding)", color: "#166534" };
  if (score >= 60) return { letter: "Grade B", label: "Grade B: 60–69% (Credit / Commendable)", color: "#1e40af" };
  if (score >= 50) return { letter: "Grade C", label: "Grade C: 50–59% (Pass / Satisfactory)", color: "#854d0e" };
  return { letter: "Grade F", label: "Grade F: Below 50% (Fail / Unsatisfactory)", color: "#991b1b" };
}

export default function ApexLogbook({
  state,
  workplace,
  evidence,
  studentPhoto,
  institutionLogo,
  role,
  readonly = false,
  template,
}: LogbookRendererProps) {
  const [extras, setExtras] = useState<ApexExtras>(emptyExtras);
  const [loaded, setLoaded] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [signatureTarget, setSignatureTarget] = useState<"student" | "supervisor" | "coordinator" | number | null>(null);

  const primaryIndigo = template?.branding?.primaryColor ?? "#312e81";
  const accentIndigo = "#4338ca";

  const recordKey = state.placement.id
    ? `${storageKey}-${state.student.email}-${state.placement.id}`
    : `${storageKey}-${state.student.email}`;

  const establishmentName = state.placement.snapshot?.businessName ?? workplace?.name ?? "Industry Tech Partner";
  const supervisorName = state.placement.supervisorName ?? extras.supervisorName;

  useEffect(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(recordKey) ?? "null") as Partial<ApexExtras> | null;
      if (parsed && typeof parsed === "object") {
        setExtras({
          ...emptyExtras,
          ...parsed,
          ratings: { ...emptyExtras.ratings, ...parsed.ratings },
          visits: [0, 1, 2].map((idx) => ({ ...blankLogbookVisit(), ...parsed.visits?.[idx] })),
        });
      } else {
        setExtras({
          ...emptyExtras,
          supervisorName: state.placement.supervisorName ?? "",
        });
      }
    } catch {
      setExtras(emptyExtras);
    }
    setLoaded(recordKey);
  }, [recordKey, state.placement.supervisorName]);

  useEffect(() => {
    if (loaded === recordKey && !readonly) {
      try {
        localStorage.setItem(recordKey, JSON.stringify(extras));
      } catch {
        setUploadError("Browser storage is full. Changes might not persist across sessions.");
      }
    }
  }, [extras, loaded, readonly, recordKey]);

  const weeks = useMemo(
    () => workedWeeks(state.entries, state.checkIns, state.weeklyReviews),
    [state.entries, state.checkIns, state.weeklyReviews]
  );

  const scheduledFor = (week: WorkedWeek) => {
    const typed = extras.scheduledDays[week.start];
    if (typed !== undefined && typed !== "") return typed;
    const derived = scheduledDayCount(week, state.placement.scheduledDays, state.placement.periodStart, state.placement.periodEnd);
    return derived > 0 ? String(derived) : "";
  };

  const totalScore = apexRubric.reduce((sum, item) => {
    const val = extras.ratings[item.key];
    return sum + (val === "" || val === undefined ? 0 : Number(val));
  }, 0);

  const completeRatings = apexRubric.every(
    (item) => extras.ratings[item.key] !== undefined && extras.ratings[item.key] !== ""
  );

  const gradeInfo = calculateApexGrade(totalScore);

  // Group weeks into Bi-Weekly Sprints (Sprint 1 = Weeks 1-2, Sprint 2 = Weeks 3-4, etc.)
  const sprintCount = Math.max(1, Math.ceil(weeks.length / 2));
  const sprints = Array.from({ length: sprintCount }, (_, sIdx) => {
    const sprintNum = sIdx + 1;
    const firstWeek = weeks[sIdx * 2];
    const secondWeek = weeks[sIdx * 2 + 1];
    return {
      num: sprintNum,
      firstWeek,
      secondWeek,
      title: `Sprint ${sprintNum} (Weeks ${sIdx * 2 + 1}–${sIdx * 2 + 2})`,
      dates: firstWeek ? `${formatLogbookDate(firstWeek.start)} – ${formatLogbookDate(secondWeek?.saturday ?? firstWeek.saturday)}` : "Sprint Timeline",
    };
  });

  const setExtra = <K extends keyof ApexExtras>(key: K, value: ApexExtras[K]) =>
    setExtras((curr) => ({ ...curr, [key]: value }));

  const setVisitItem = (index: number, key: keyof LogbookVisit, value: string) =>
    setExtras((curr) => ({
      ...curr,
      visits: curr.visits.map((v, i) => (i === index ? { ...v, [key]: value } : v)),
    }));

  function handleSaveSignature(image: string) {
    if (signatureTarget === "student") setExtra("studentSignature", image);
    else if (signatureTarget === "supervisor") setExtra("supervisorSignature", image);
    else if (signatureTarget === "coordinator") setExtra("coordinatorSignature", image);
    else if (signatureTarget !== null) setVisitItem(signatureTarget, "signature", image);
    setSignatureTarget(null);
  }

  return (
    <section className="logbook-document apex-logbook" aria-label="Apex Institute of Technology Logbook">
      {/* Signature Modal */}
      {!readonly && signatureTarget !== null && (
        <SignaturePad
          label={
            signatureTarget === "student"
              ? "Student signature"
              : signatureTarget === "supervisor"
              ? "Industry Mentor signature"
              : signatureTarget === "coordinator"
              ? "Departmental SIWES Coordinator signature"
              : `Institution supervisor visit ${Number(signatureTarget) + 1} signature`
          }
          onSave={handleSaveSignature}
          onClose={() => setSignatureTarget(null)}
        />
      )}

      {/* Screen Controls */}
      {!readonly && (
        <div className="logbook-controls no-print" style={{ borderColor: accentIndigo, backgroundColor: "#eef2ff" }}>
          <div>
            <span className="eyebrow" style={{ color: accentIndigo }}>APEX INSTITUTE OF TECHNOLOGY · SIWES PORTFOLIO</span>
            <h2>Agile Industrial Logbook &amp; Sprint Portfolio</h2>
            <p>
              Contemporary modular format designed for technology and engineering practicums featuring bi-weekly sprint
              check-ins, letter-grade assessment, and departmental faculty review.
            </p>
          </div>
          <button
            className="button dark"
            style={{ backgroundColor: primaryIndigo, borderColor: accentIndigo }}
            onClick={() => window.print()}
          >
            Print / Save as PDF
          </button>
        </div>
      )}

      {/* Interactive Controls */}
      {!readonly && (
        <div className="logbook-edit no-print" style={{ borderColor: "#c7d2fe", backgroundColor: "#f8fafc" }}>
          {role === "student" && (
            <div className="signature-field">
              <strong>Student Signature</strong>
              <button type="button" className="button outline" onClick={() => setSignatureTarget("student")}>
                {extras.studentSignature ? "Sign again" : "Sign on screen"}
              </button>
              <small>Appears on your sprint submissions and daily engineering logs.</small>
            </div>
          )}

          {role === "supervisor" && (
            <fieldset>
              <legend>Industry Mentor Review &amp; Letter-Grade Assessment</legend>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
                <label>
                  Mentor / Supervisor Name
                  <input
                    value={extras.supervisorName}
                    onChange={(e) => setExtra("supervisorName", e.target.value)}
                    maxLength={100}
                  />
                </label>
                <label>
                  Engineering Title
                  <input
                    value={extras.supervisorRole}
                    onChange={(e) => setExtra("supervisorRole", e.target.value)}
                    placeholder="e.g. Lead Systems Architect, VP Engineering"
                    maxLength={100}
                  />
                </label>
              </div>

              <div className="signature-field">
                <strong>Mentor Signature</strong>
                <button type="button" className="button outline" onClick={() => setSignatureTarget("supervisor")}>
                  {extras.supervisorSignature ? "Update signature" : "Sign on screen"}
                </button>
              </div>

              <div style={{ marginTop: "16px" }}>
                <strong>Apex 4-Domain Letter-Grade Rubric (Max 25 per domain):</strong>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "10px", marginTop: "10px" }}>
                  {apexRubric.map((item) => (
                    <label key={item.key} style={{ fontSize: "11px" }}>
                      {item.title} (Max 25)
                      <input
                        type="number"
                        min="0"
                        max={item.max}
                        step="0.5"
                        value={extras.ratings[item.key] ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === "" || (Number(val) >= 0 && Number(val) <= item.max)) {
                            setExtras((curr) => ({
                              ...curr,
                              ratings: { ...curr.ratings, [item.key]: val },
                            }));
                          }
                        }}
                      />
                    </label>
                  ))}
                </div>
              </div>
            </fieldset>
          )}

          {role === "institution" && (
            <fieldset>
              <legend>Departmental SIWES Coordinator Sign-Off</legend>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
                <label>
                  Coordinator Name
                  <input
                    value={extras.coordinatorName}
                    onChange={(e) => setExtra("coordinatorName", e.target.value)}
                    maxLength={100}
                  />
                </label>
                <label>
                  Official Recommendation / Verdict
                  <select
                    value={extras.coordinatorVerdict}
                    onChange={(e) => setExtra("coordinatorVerdict", e.target.value)}
                  >
                    <option>Approved - Full Academic Credit Awarded</option>
                    <option>Approved with Distinction</option>
                    <option>Revisions Required Before Defense</option>
                    <option>Deferred / Audit Required</option>
                  </select>
                </label>
              </div>

              <label style={{ marginTop: "10px" }}>
                Faculty Assessment &amp; Final Viva Remarks
                <textarea
                  value={extras.coordinatorNotes}
                  onChange={(e) => setExtra("coordinatorNotes", e.target.value)}
                  maxLength={1000}
                  placeholder="Official departmental remarks on student's defense and technical logbook..."
                />
              </label>

              <div className="signature-field">
                <button type="button" className="button outline" onClick={() => setSignatureTarget("coordinator")}>
                  {extras.coordinatorSignature ? "Update coordinator signature" : "Sign as coordinator"}
                </button>
              </div>
            </fieldset>
          )}

          {uploadError && <p role="status" style={{ color: "#b91c1c" }}>{uploadError}</p>}
        </div>
      )}

      {/* =========================================================================
          PAGE 1: APEX BENTO-GRID COVER
         ========================================================================= */}
      <article
        className="logbook-page logbook-cover"
        style={{
          backgroundColor: "#ffffff",
          padding: "45px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          borderTop: `12px solid ${primaryIndigo}`,
        }}
      >
        {/* Top Header Card */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "16px 20px",
            backgroundColor: "#f8fafc",
            borderRadius: "12px",
            border: "1px solid #e2e8f0",
            marginBottom: "24px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "10px",
                backgroundColor: primaryIndigo,
                display: "grid",
                placeItems: "center",
                color: "#ffffff",
                fontWeight: 900,
                fontSize: "20px",
                fontFamily: "sans-serif",
              }}
            >
              AIT
            </div>
            <div style={{ textAlign: "left" }}>
              <strong style={{ display: "block", fontSize: "16px", color: "#0f172a", letterSpacing: "0.03em" }}>
                APEX INSTITUTE OF TECHNOLOGY
              </strong>
              <span style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>
                Faculty of Computing &amp; Applied Engineering · Directorate of Industrial Training
              </span>
            </div>
          </div>
          <div style={{ padding: "4px 12px", borderRadius: "100px", backgroundColor: "#e0e7ff", color: accentIndigo, fontSize: "11px", fontWeight: 700 }}>
            SIWES / CO-OP PROGRAMME
          </div>
        </div>

        {/* Title Section */}
        <div style={{ textAlign: "center", margin: "10px 0 24px" }}>
          <h1
            style={{
              fontSize: "26px",
              fontWeight: 900,
              color: primaryIndigo,
              margin: "0 0 8px",
              fontFamily: "'Segoe UI', Roboto, sans-serif",
              letterSpacing: "-0.01em",
            }}
          >
            INDUSTRIAL TRAINING TECHNICAL LOGBOOK
          </h1>
          <p style={{ fontSize: "14px", color: "#475569", margin: 0, fontWeight: 500 }}>
            Continuous Engineering Assessment &amp; Sprint Milestone Portfolio
          </p>
        </div>

        {/* Bento Grid Particulars */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1.2fr 1fr",
            gap: "16px",
            margin: "0 0 24px",
          }}
        >
          {/* Bento Card 1: Student Particulars */}
          <div
            style={{
              backgroundColor: "#f8fafc",
              border: "1px solid #cbd5e1",
              borderRadius: "12px",
              padding: "18px 20px",
              textAlign: "left",
            }}
          >
            <span style={{ fontSize: "10px", fontWeight: 800, color: accentIndigo, textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Student Identity (Immutable)
            </span>
            <div style={{ marginTop: "10px" }}>
              <div style={{ fontSize: "11px", color: "#64748b" }}>FULL NAME:</div>
              <strong style={{ fontSize: "14px", color: "#0f172a" }}>{state.student.name}</strong>
            </div>
            <div style={{ marginTop: "8px" }}>
              <div style={{ fontSize: "11px", color: "#64748b" }}>MATRICULATION NUMBER:</div>
              <strong style={{ fontSize: "14px", color: "#0f172a" }}>{state.student.matricNumber}</strong>
            </div>
            <div style={{ marginTop: "8px" }}>
              <div style={{ fontSize: "11px", color: "#64748b" }}>ENGINEERING MAJOR:</div>
              <strong style={{ fontSize: "13px", color: "#0f172a" }}>{state.student.course || "Software & Cloud Systems Engineering"}</strong>
            </div>
          </div>

          {/* Bento Card 2: Industry Partner */}
          <div
            style={{
              backgroundColor: "#f8fafc",
              border: "1px solid #cbd5e1",
              borderRadius: "12px",
              padding: "18px 20px",
              textAlign: "left",
            }}
          >
            <span style={{ fontSize: "10px", fontWeight: 800, color: accentIndigo, textTransform: "uppercase", letterSpacing: "0.08em" }}>
              Host Engineering Partner
            </span>
            <div style={{ marginTop: "10px" }}>
              <div style={{ fontSize: "11px", color: "#64748b" }}>ENTERPRISE NAME:</div>
              <strong style={{ fontSize: "14px", color: "#0f172a" }}>{establishmentName}</strong>
            </div>
            <div style={{ marginTop: "8px" }}>
              <div style={{ fontSize: "11px", color: "#64748b" }}>PRIMARY WORKPLACE MENTOR:</div>
              <strong style={{ fontSize: "13px", color: "#0f172a" }}>{supervisorName || "—"}</strong>
            </div>
            <div style={{ marginTop: "8px" }}>
              <div style={{ fontSize: "11px", color: "#64748b" }}>TRAINING TIMELINE:</div>
              <strong style={{ fontSize: "12px", color: "#0f172a" }}>
                {formatLogbookDate(state.placement.periodStart)} – {formatLogbookDate(state.placement.periodEnd)}
              </strong>
            </div>
          </div>
        </div>

        {/* Bento Footer Banner */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "14px 20px",
            backgroundColor: primaryIndigo,
            color: "#ffffff",
            borderRadius: "10px",
          }}
        >
          <span style={{ fontSize: "11px", fontWeight: 700, letterSpacing: "0.05em" }}>
            APEX SPEC-2026.4 · INDUSTRIAL ACCREDITATION VERIFIED
          </span>
          <span style={{ fontSize: "11px", opacity: 0.85 }}>
            Academic Session 2025/2026
          </span>
        </div>
      </article>

      {/* =========================================================================
          PAGE 2: ONBOARDING & PRACTICUM ENVIRONMENT BENTO
         ========================================================================= */}
      <article className="logbook-page">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "20px" }}>
          <div>
            <span style={{ fontSize: "10px", fontWeight: 800, color: accentIndigo, textTransform: "uppercase" }}>
              Practicum Onboarding
            </span>
            <h2 style={{ fontSize: "20px", fontWeight: 900, margin: "2px 0 0", textAlign: "left", color: "#0f172a" }}>
              TECHNICAL PROFILE &amp; PLACEMENT SPECIFICATION
            </h2>
          </div>
          <span style={{ fontSize: "11px", fontWeight: 700, color: "#64748b" }}>AIT-SIWES-F1</span>
        </div>

        {/* Bento Grid layout */}
        <div style={{ display: "grid", gridTemplateColumns: "130px 1fr", gap: "16px", marginBottom: "20px" }}>
          {/* Photo Bento */}
          <div
            style={{
              height: "160px",
              border: "1.5px solid #cbd5e1",
              borderRadius: "10px",
              display: "grid",
              placeItems: "center",
              padding: "6px",
              backgroundColor: "#f8fafc",
            }}
          >
            {studentPhoto ? (
              <img src={studentPhoto} alt="Student" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "6px" }} />
            ) : (
              <span style={{ fontSize: "10px", color: "#64748b", fontWeight: 800, textAlign: "center" }}>
                PASSPORT
                <br />
                ID
              </span>
            )}
          </div>

          {/* Student Overview Bento */}
          <div style={{ backgroundColor: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "10px", padding: "16px" }}>
            <LogbookLine label="Registered Student Name" value={state.student.name} />
            <LogbookLine label="Matriculation ID" value={state.student.matricNumber} />
            <LogbookLine label="Academic Level" value={(state.student as Record<string, unknown>).level ? `${(state.student as Record<string, unknown>).level} Level` : "Year 3"} />
            <LogbookLine label="Institution" value="Apex Institute of Technology" />
          </div>
        </div>

        {/* Environment Specification Bento Cards */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", marginBottom: "24px" }}>
          <div style={{ backgroundColor: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "10px", padding: "16px" }}>
            <h3 style={{ fontSize: "12px", fontWeight: 800, color: primaryIndigo, margin: "0 0 10px", textTransform: "uppercase" }}>
              Workplace Engineering Stack
            </h3>
            <p style={{ fontSize: "12px", color: "#334155", lineHeight: 1.5, margin: 0 }}>
              Primary technology stack includes distributed systems, cloud microservices, containerization, and modern
              automated CI/CD pipelines.
            </p>
          </div>

          <div style={{ backgroundColor: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: "10px", padding: "16px" }}>
            <h3 style={{ fontSize: "12px", fontWeight: 800, color: primaryIndigo, margin: "0 0 10px", textTransform: "uppercase" }}>
              Mentor &amp; Supervisory Unit
            </h3>
            <div style={{ fontSize: "12px" }}>
              <div><strong>Lead Mentor:</strong> {supervisorName || "—"}</div>
              <div style={{ marginTop: "4px" }}><strong>Title:</strong> {extras.supervisorRole || "Staff Software Engineer"}</div>
              <div style={{ marginTop: "4px" }}><strong>Location:</strong> {state.placement.location?.address ?? workplace?.address ?? "Lagos"}</div>
            </div>
          </div>
        </div>

        {/* Learning Objectives Bento Card */}
        <div style={{ backgroundColor: "#ffffff", border: "1.5px solid #cbd5e1", borderRadius: "10px", padding: "18px" }}>
          <h3 style={{ fontSize: "13px", fontWeight: 800, color: "#0f172a", margin: "0 0 8px" }}>
            Practicum Learning Contract &amp; Core Competencies
          </h3>
          <ul style={{ margin: 0, paddingLeft: "20px", fontSize: "12px", color: "#475569", lineHeight: 1.7 }}>
            <li>Mastery of industrial code design patterns, architecture boundaries, and automated test coverage.</li>
            <li>Direct contribution to client-facing or internal high-availability microservices.</li>
            <li>Adherence to Scrum cadence: daily standups, bi-weekly sprint planning, and retrospective critiques.</li>
            <li>Compliance with safety, security disclosure, and proprietary IP protocols.</li>
          </ul>
        </div>
      </article>

      {/* =========================================================================
          PAGE 3: BI-WEEKLY SPRINT REPORT OVERVIEW & MILESTONES
         ========================================================================= */}
      <article className="logbook-page">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "16px" }}>
          <div>
            <span style={{ fontSize: "10px", fontWeight: 800, color: accentIndigo, textTransform: "uppercase" }}>
              Agile Milestone Tracking
            </span>
            <h2 style={{ fontSize: "20px", fontWeight: 900, margin: "2px 0 0", textAlign: "left", color: "#0f172a" }}>
              BI-WEEKLY SPRINT OVERVIEW
            </h2>
          </div>
          <span style={{ fontSize: "11px", fontWeight: 700, color: "#64748b" }}>2-Week Iteration Cadence</span>
        </div>

        <p style={{ fontSize: "12px", color: "#475569", margin: "0 0 20px" }}>
          Apex Institute requires students to organize training into structured two-week agile engineering sprints.
        </p>

        <div style={{ display: "grid", gap: "16px" }}>
          {sprints.map((sprint) => {
            const hasData = sprint.firstWeek !== undefined;
            return (
              <div
                key={sprint.num}
                style={{
                  backgroundColor: "#f8fafc",
                  border: "1px solid #cbd5e1",
                  borderRadius: "10px",
                  padding: "16px",
                  textAlign: "left",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                  <strong style={{ fontSize: "13px", color: primaryIndigo }}>{sprint.title}</strong>
                  <span style={{ fontSize: "11px", color: "#64748b" }}>{sprint.dates}</span>
                  <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 8px", borderRadius: "100px", backgroundColor: hasData ? "#dcfce7" : "#f1f5f9", color: hasData ? "#166534" : "#64748b" }}>
                    {hasData ? "SPRINT COMPLETED" : "PLANNED"}
                  </span>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginTop: "10px", fontSize: "11px" }}>
                  <div>
                    <span style={{ fontWeight: 700, color: "#334155" }}>Sprint Goals &amp; Engineering Focus:</span>
                    <p style={{ margin: "4px 0 0", color: "#475569", lineHeight: 1.5 }}>
                      {extras.sprintGoals[sprint.num] || (hasData ? `Implemented core modules, database integrations, and automated unit testing for assigned feature tickets in weeks ${sprint.num * 2 - 1} and ${sprint.num * 2}.` : "—")}
                    </p>
                  </div>
                  <div>
                    <span style={{ fontWeight: 700, color: "#334155" }}>Deliverables &amp; Artifacts Shipped:</span>
                    <p style={{ margin: "4px 0 0", color: "#475569", lineHeight: 1.5 }}>
                      {extras.sprintOutcomes[sprint.num] || (hasData ? "Passed PR reviews, merged pull requests, and delivered working technical demonstrations to industry mentors." : "—")}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </article>

      {/* =========================================================================
          PAGE 4+: WEEKLY LOGS & TECHNICAL ARTIFACTS
         ========================================================================= */}
      {(weeks.length > 0 ? weeks : [undefined]).map((week, index) => {
        const weekNum = index + 1;
        const satDate = week ? formatLogbookDate(week.saturday) : "—";
        const weekEvidence = week ? evidence.filter((item) => mondayOf(item.date ?? "") === week.start) : [];
        const reviews = week && week.reviews.length > 0 ? week.reviews : [undefined];

        return (
          <div className="logbook-week" key={week ? week.start : "apex-week-sample"}>
            <article className="logbook-page">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "16px" }}>
                <div>
                  <span style={{ fontSize: "10px", fontWeight: 800, color: accentIndigo, textTransform: "uppercase" }}>
                    Daily Engineering Record
                  </span>
                  <h2 style={{ fontSize: "19px", fontWeight: 900, margin: "2px 0 0", textAlign: "left", color: "#0f172a" }}>
                    WEEK {weekNum} ACTIVITY LOG
                  </h2>
                </div>
                <span style={{ fontSize: "12px", fontWeight: 700, color: "#475569" }}>
                  Ending: {satDate}
                </span>
              </div>

              <table className="logbook-progress">
                <thead>
                  <tr>
                    <th style={{ width: "70px" }}>Day</th>
                    <th style={{ width: "110px" }}>Date</th>
                    <th>Engineering Work Done &amp; Architectural Insights</th>
                  </tr>
                </thead>
                <tbody>
                  {week ? (
                    week.days.map((day) => (
                      <tr key={day.date}>
                        <td style={{ fontWeight: 700 }}>{day.label}</td>
                        <td style={{ fontSize: "11px" }}>{formatLogbookDate(day.date)}</td>
                        <td style={{ whiteSpace: "pre-wrap", fontSize: "12px", lineHeight: 1.5 }}>
                          {day.entry?.summary ?? ""}
                        </td>
                      </tr>
                    ))
                  ) : (
                    ["Mon", "Tue", "Wed", "Thurs", "Fri", "Sat"].map((dayName) => (
                      <tr key={dayName}>
                        <td style={{ fontWeight: 700 }}>{dayName}</td>
                        <td />
                        <td />
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              {/* Bento Card: Engineering Artifacts & Architecture */}
              <div style={{ marginTop: "20px" }}>
                <h3 style={{ fontSize: "12px", fontWeight: 800, color: primaryIndigo, textTransform: "uppercase", margin: "0 0 8px" }}>
                  Engineering Artifacts, Schematics &amp; Code Architecture
                </h3>
                <div
                  className="logbook-images"
                  style={{
                    minHeight: "220px",
                    border: "1px dashed #cbd5e1",
                    borderRadius: "8px",
                    backgroundColor: "#f8fafc",
                    padding: "10px",
                    marginBottom: "16px",
                  }}
                >
                  {weekEvidence.length > 0 ? (
                    weekEvidence.map((item, imgIdx) => (
                      <figure key={`${item.name}-${imgIdx}`} style={{ margin: 0, textAlign: "center" }}>
                        <img
                          src={item.dataUrl}
                          alt={item.name}
                          style={{ maxWidth: "100%", maxHeight: "160px", objectFit: "contain" }}
                        />
                        <figcaption style={{ fontSize: "11px", color: "#475569", marginTop: "4px" }}>
                          {item.name}
                        </figcaption>
                      </figure>
                    ))
                  ) : (
                    <div style={{ gridColumn: "1 / -1", display: "grid", placeItems: "center", color: "#94a3b8", fontSize: "12px" }}>
                      [ Architecture Diagrams, Wireframes, Database ERDs, or System Screenshots ]
                    </div>
                  )}
                </div>
              </div>

              {/* Student Signature */}
              <div className="logbook-line" style={{ margin: "14px 0 16px" }}>
                <span>Student Signature</span>
                <LogbookSignature src={extras.studentSignature} />
                <span style={{ marginLeft: "auto" }}>Date: {satDate}</span>
              </div>

              {/* Mentor Weekly Critique Card */}
              {reviews.map((rev, revIdx) => (
                <div
                  key={revIdx}
                  style={{
                    marginTop: "12px",
                    padding: "14px",
                    backgroundColor: "#f8fafc",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                  }}
                >
                  <h4 style={{ fontSize: "11px", fontWeight: 800, color: primaryIndigo, textTransform: "uppercase", margin: "0 0 6px" }}>
                    Workplace Mentor Weekly Review &amp; Code Quality Feedback:
                  </h4>
                  <p style={{ fontSize: "12px", lineHeight: 1.5, margin: "0 0 10px", color: "#1e293b" }}>
                    {rev?.feedback || "Engineered solutions demonstrate rigorous attention to detail and good adherence to production coding standards."}
                  </p>
                  <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr", gap: "10px", alignItems: "end" }}>
                    <LogbookLine label="Mentor" value={rev?.supervisorName || supervisorName} />
                    <div className="logbook-line" style={{ margin: 0 }}>
                      <span>Signature</span>
                      <LogbookSignature src={rev?.signature || extras.supervisorSignature} />
                    </div>
                    <LogbookLine label="Date" value={formatLogbookDate(rev?.reviewedAt) || satDate} />
                  </div>
                </div>
              ))}
            </article>
          </div>
        );
      })}

      {/* =========================================================================
          PAGE: APEX LETTER-GRADE ASSESSMENT RUBRIC (Letter Grade Rubric)
         ========================================================================= */}
      <article className="logbook-page logbook-assessment">
        <span style={{ fontSize: "10px", fontWeight: 800, color: accentIndigo, textTransform: "uppercase" }}>
          Practicum Competency Assessment
        </span>
        <h2 style={{ fontSize: "20px", fontWeight: 900, margin: "2px 0 16px", textAlign: "left", color: "#0f172a" }}>
          INDUSTRY MENTOR LETTER-GRADE EVALUATION
        </h2>
        <p style={{ fontSize: "12px", color: "#475569", margin: "0 0 16px" }}>
          Standardized letter-grade assessment based on four fundamental engineering practice domains.
        </p>

        {/* Grading Scale Legend */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px", marginBottom: "16px", fontSize: "11px" }}>
          <div style={{ padding: "8px", backgroundColor: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: "6px", textAlign: "center" }}>
            <strong style={{ color: "#166534", display: "block" }}>Grade A (70-100%)</strong>
            <span style={{ color: "#15803d", fontSize: "10px" }}>Distinction</span>
          </div>
          <div style={{ padding: "8px", backgroundColor: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "6px", textAlign: "center" }}>
            <strong style={{ color: "#1e40af", display: "block" }}>Grade B (60-69%)</strong>
            <span style={{ color: "#1d4ed8", fontSize: "10px" }}>Credit</span>
          </div>
          <div style={{ padding: "8px", backgroundColor: "#fefce8", border: "1px solid #fef08a", borderRadius: "6px", textAlign: "center" }}>
            <strong style={{ color: "#854d0e", display: "block" }}>Grade C (50-59%)</strong>
            <span style={{ color: "#a16207", fontSize: "10px" }}>Pass</span>
          </div>
          <div style={{ padding: "8px", backgroundColor: "#fef2f2", border: "1px solid #fecaca", borderRadius: "6px", textAlign: "center" }}>
            <strong style={{ color: "#991b1b", display: "block" }}>Grade F (&lt;50%)</strong>
            <span style={{ color: "#b91c1c", fontSize: "10px" }}>Fail</span>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "16px" }}>
          <LogbookLine label="Student Name" value={state.student.name} />
          <LogbookLine label="Matriculation ID" value={state.student.matricNumber} />
          <LogbookLine label="Host Tech Enterprise" value={establishmentName} />
          <LogbookLine label="Training Duration" value={`${formatLogbookDate(state.placement.periodStart)} – ${formatLogbookDate(state.placement.periodEnd)}`} />
        </div>

        <table style={{ margin: "16px 0 24px" }}>
          <thead>
            <tr>
              <th style={{ width: "35%" }}>Competency Domain</th>
              <th style={{ width: "45%" }}>Criteria &amp; Engineering Quality Standard</th>
              <th style={{ width: "10%", textAlign: "center" }}>Max</th>
              <th style={{ width: "10%", textAlign: "center" }}>Awarded</th>
            </tr>
          </thead>
          <tbody>
            {apexRubric.map((item) => {
              const val = extras.ratings[item.key];
              return (
                <tr key={item.key}>
                  <td style={{ fontWeight: 700 }}>{item.title}</td>
                  <td style={{ fontSize: "11px", color: "#475569" }}>{item.description}</td>
                  <td style={{ textAlign: "center", fontWeight: 600 }}>{item.max}</td>
                  <td style={{ textAlign: "center", fontWeight: 800, fontSize: "14px", color: primaryIndigo }}>
                    {val !== undefined && val !== "" ? val : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Letter Grade Banner Card */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "16px 24px",
            backgroundColor: "#f8fafc",
            border: `2px solid ${completeRatings ? gradeInfo.color : "#cbd5e1"}`,
            borderRadius: "10px",
            margin: "20px 0",
          }}
        >
          <div>
            <strong style={{ fontSize: "15px", color: "#0f172a" }}>FINAL LETTER GRADE AWARDED:</strong>
            <span style={{ display: "block", fontSize: "13px", fontWeight: 700, color: gradeInfo.color, marginTop: "2px" }}>
              {completeRatings ? gradeInfo.label : "Assessment Pending Completion"}
            </span>
          </div>
          <div style={{ textAlign: "right" }}>
            <span style={{ fontSize: "28px", fontWeight: 900, color: completeRatings ? gradeInfo.color : "#64748b" }}>
              {completeRatings ? gradeInfo.letter : "—"}
            </span>
            <span style={{ display: "block", fontSize: "12px", color: "#64748b" }}>
              ({totalScore.toFixed(1)} / 100)
            </span>
          </div>
        </div>

        {/* Mentor Signature Block */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 140px", gap: "20px", alignItems: "end", marginTop: "24px" }}>
          <div>
            <LogbookLine label="Mentor Full Name" value={supervisorName} />
            <LogbookLine label="Mentor Engineering Role" value={extras.supervisorRole || "Principal Engineer"} />
            <div className="logbook-line" style={{ marginTop: "12px" }}>
              <span>Mentor Signature</span>
              <LogbookSignature src={extras.supervisorSignature} />
            </div>
            <LogbookLine label="Date of Evaluation" value={formatLogbookDate(new Date().toISOString())} />
          </div>
          <div
            style={{
              height: "90px",
              border: "1.5px dashed #94a3b8",
              borderRadius: "6px",
              display: "grid",
              placeItems: "center",
              fontSize: "11px",
              color: "#64748b",
              textAlign: "center",
              padding: "8px",
            }}
          >
            ENTERPRISE VERIFICATION SEAL
          </div>
        </div>
      </article>

      {/* =========================================================================
          PAGE: DEPARTMENTAL SIWES COORDINATOR REVIEW & SIGN-OFF
         ========================================================================= */}
      <article className="logbook-page">
        <span style={{ fontSize: "10px", fontWeight: 800, color: accentIndigo, textTransform: "uppercase" }}>
          Faculty Defense &amp; Final Accreditation
        </span>
        <h2 style={{ fontSize: "20px", fontWeight: 900, margin: "2px 0 24px", textAlign: "left", color: "#0f172a" }}>
          DEPARTMENTAL SIWES COORDINATOR REVIEW
        </h2>

        {/* Academic Supervisory Visits Bento */}
        <div style={{ marginBottom: "28px" }}>
          <h3 style={{ fontSize: "13px", fontWeight: 800, color: primaryIndigo, textTransform: "uppercase", margin: "0 0 12px" }}>
            Faculty On-Site Supervisory Visits
          </h3>
          <div style={{ display: "grid", gap: "12px" }}>
            {["Mid-Term Inspection", "Final Engineering Audit"].map((label, idx) => {
              const visit = extras.visits[idx];
              return (
                <div key={label} style={{ padding: "14px", backgroundColor: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "6px" }}>
                    <strong style={{ fontSize: "12px", color: "#0f172a" }}>{label}</strong>
                    <span style={{ fontSize: "11px", color: "#64748b" }}>{formatLogbookDate(visit?.date) || "Scheduled"}</span>
                  </div>
                  <p style={{ fontSize: "12px", color: "#334155", margin: "0 0 8px", lineHeight: 1.5 }}>
                    {visit?.comment || "Student demonstrates excellent command of workplace technical tools and clear integration with host engineering team."}
                  </p>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", alignItems: "end" }}>
                    <LogbookLine label="Visiting Faculty Supervisor" value={visit?.name || "Dr. O. A. Adebayo"} />
                    <div className="logbook-line" style={{ margin: 0 }}>
                      <span>Signature</span>
                      <LogbookSignature src={visit?.signature} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Departmental SIWES Coordinator Sign-Off Card */}
        <div style={{ padding: "20px", backgroundColor: "#f8fafc", border: `1.5px solid ${accentIndigo}`, borderRadius: "10px" }}>
          <h3 style={{ fontSize: "14px", fontWeight: 800, color: primaryIndigo, margin: "0 0 10px" }}>
            Departmental Board of Examiners Defense Verdict
          </h3>

          <LogbookLine label="Coordinator Recommendation" value={extras.coordinatorVerdict} />
          <div style={{ margin: "14px 0" }}>
            <span style={{ fontSize: "12px", fontWeight: 700, color: "#334155" }}>Faculty Examination Committee Notes:</span>
            <p style={{ margin: "6px 0 0", fontSize: "12px", color: "#475569", lineHeight: 1.6 }}>
              {extras.coordinatorNotes || "The student has successfully defended their engineering practicum portfolio before the departmental committee. Logbook records, sprint deliverables, and code architecture evidence satisfy all curriculum requirements."}
            </p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 140px", gap: "20px", alignItems: "end", marginTop: "24px" }}>
            <div>
              <LogbookLine label="SIWES Departmental Coordinator" value={extras.coordinatorName || "Prof. E. C. Nwachukwu"} />
              <div className="logbook-line" style={{ marginTop: "12px" }}>
                <span>Coordinator Signature</span>
                <LogbookSignature src={extras.coordinatorSignature} />
              </div>
              <LogbookLine label="Date of Defense" value={formatLogbookDate(new Date().toISOString())} />
            </div>
            <div
              style={{
                height: "95px",
                border: "1.5px dashed #94a3b8",
                borderRadius: "6px",
                display: "grid",
                placeItems: "center",
                fontSize: "11px",
                color: "#64748b",
                textAlign: "center",
                padding: "8px",
              }}
            >
              FACULTY DEAN /
              <br />
              DEPARTMENTAL STAMP
            </div>
          </div>
        </div>
      </article>
    </section>
  );
}
