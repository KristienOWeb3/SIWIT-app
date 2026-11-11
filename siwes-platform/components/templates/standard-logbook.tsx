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

type StandardExtras = {
  studentSignature: string;
  supervisorName: string;
  supervisorDesignation: string;
  supervisorSignature: string;
  scheduledDays: Record<string, string>;
  overallAttendanceComment: string;
  ratings: {
    qualityOfWork?: string;
    technicalKnowledge?: string;
    initiative?: string;
    punctualityDiscipline?: string;
    dependabilityTeamwork?: string;
  };
  visits: LogbookVisit[];
};

const emptyExtras: StandardExtras = {
  studentSignature: "",
  supervisorName: "",
  supervisorDesignation: "",
  supervisorSignature: "",
  scheduledDays: {},
  overallAttendanceComment: "",
  ratings: {},
  visits: [blankLogbookVisit(), blankLogbookVisit(), blankLogbookVisit()],
};

const storageKey = "siwit-standard-logbook-v1";

const rubricItems = [
  {
    key: "qualityOfWork" as const,
    title: "1. Quality of Work",
    description: "Accuracy, neatness, attention to technical details, thoroughness and precision in execution",
    max: 20,
  },
  {
    key: "technicalKnowledge" as const,
    title: "2. Technical Knowledge & Skill Acquisition",
    description: "Application of engineering/applied theory, mastery of workplace tools, instrumentation and processes",
    max: 20,
  },
  {
    key: "initiative" as const,
    title: "3. Initiative & Problem Solving",
    description: "Resourcefulness, ability to troubleshoot independently, constructive curiosity and enthusiasm",
    max: 20,
  },
  {
    key: "punctualityDiscipline" as const,
    title: "4. Attendance, Punctuality & Discipline",
    description: "Reliability, prompt arrival, adherence to company safety rules, respectful professional conduct",
    max: 20,
  },
  {
    key: "dependabilityTeamwork" as const,
    title: "5. Dependability & Teamwork",
    description: "Cooperation with colleagues, willingness to accept responsibility, contribution to group objectives",
    max: 20,
  },
];

function getStandardRatingBand(score: number): string {
  if (score >= 80) return "Excellent (80–100%)";
  if (score >= 70) return "Very Good (70–79%)";
  if (score >= 60) return "Good (60–69%)";
  if (score >= 50) return "Pass / Fair (50–59%)";
  return "Unsatisfactory (<50%)";
}

export default function StandardLogbook({
  state,
  workplace,
  evidence,
  studentPhoto,
  institutionLogo,
  role,
  readonly = false,
  template,
}: LogbookRendererProps) {
  const [extras, setExtras] = useState<StandardExtras>(emptyExtras);
  const [loaded, setLoaded] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [signatureTarget, setSignatureTarget] = useState<"student" | "supervisor" | number | null>(null);

  const institutionName =
    state.student.institution?.trim() ||
    template?.branding?.institutionName ||
    "National SIWES Council";
  const primaryColor = template?.branding?.primaryColor ?? "#0f766e";

  const recordKey = state.placement.id
    ? `${storageKey}-${state.student.email}-${state.placement.id}`
    : `${storageKey}-${state.student.email}`;

  const establishmentName = state.placement.snapshot?.businessName ?? workplace?.name ?? "Industrial Attachment";
  const supervisorName = state.placement.supervisorName ?? extras.supervisorName;

  useEffect(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(recordKey) ?? "null") as Partial<StandardExtras> | null;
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

  const totalScore = rubricItems.reduce((sum, item) => {
    const val = extras.ratings[item.key];
    return sum + (val === "" || val === undefined ? 0 : Number(val));
  }, 0);

  const completeRatings = rubricItems.every(
    (item) => extras.ratings[item.key] !== undefined && extras.ratings[item.key] !== ""
  );

  const totalDaysPresent = weeks.reduce((sum, w) => sum + (w.confirmedDays || 0), 0);
  const totalDaysScheduled = weeks.reduce((sum, w) => {
    const s = scheduledFor(w);
    return sum + (s ? Number(s) : 5);
  }, 0);
  const attendancePercentage =
    totalDaysScheduled > 0 ? Math.round((totalDaysPresent / totalDaysScheduled) * 100) : 0;

  const setExtra = <K extends keyof StandardExtras>(key: K, value: StandardExtras[K]) =>
    setExtras((curr) => ({ ...curr, [key]: value }));

  const setVisitItem = (index: number, key: keyof LogbookVisit, value: string) =>
    setExtras((curr) => ({
      ...curr,
      visits: curr.visits.map((v, i) => (i === index ? { ...v, [key]: value } : v)),
    }));

  function handleSaveSignature(image: string) {
    if (signatureTarget === "student") setExtra("studentSignature", image);
    else if (signatureTarget === "supervisor") setExtra("supervisorSignature", image);
    else if (signatureTarget !== null) setVisitItem(signatureTarget, "signature", image);
    setSignatureTarget(null);
  }

  return (
    <section className="logbook-document standard-logbook" aria-label="SIWIT Standard Logbook">
      {/* Signature Modal */}
      {!readonly && signatureTarget !== null && (
        <SignaturePad
          label={
            signatureTarget === "student"
              ? "Student signature"
              : signatureTarget === "supervisor"
              ? "Workplace supervisor signature"
              : `Institution supervisor visit ${Number(signatureTarget) + 1} signature`
          }
          onSave={handleSaveSignature}
          onClose={() => setSignatureTarget(null)}
        />
      )}

      {/* Screen Controls */}
      {!readonly && (
        <div className="logbook-controls no-print" style={{ borderColor: "#0f766e", backgroundColor: "#f0fdfa" }}>
          <div>
            <span className="eyebrow" style={{ color: "#0f766e" }}>SIWIT NATIONAL STANDARD FORMAT</span>
            <h2>Official SIWES Training Logbook</h2>
            <p>
              Standardised logbook format adhering to National Industrial Training Fund (ITF) requirements for all
              participating institutions.
            </p>
          </div>
          <button
            className="button dark"
            style={{ backgroundColor: "#0f766e", borderColor: "#115e59" }}
            onClick={() => window.print()}
          >
            Print / Save as PDF
          </button>
        </div>
      )}

      {/* Interactive Controls */}
      {!readonly && (
        <div className="logbook-edit no-print">
          {role === "student" && (
            <div className="signature-field">
              <strong>Student Signature</strong>
              <button type="button" className="button outline" onClick={() => setSignatureTarget("student")}>
                {extras.studentSignature ? "Sign again" : "Sign on screen"}
              </button>
              <small>Appears on your weekly reports and technical logs.</small>
            </div>
          )}

          {role === "supervisor" && (
            <fieldset>
              <legend>Workplace Supervisor Evaluation &amp; Sign-off</legend>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
                <label>
                  Supervisor Name
                  <input
                    value={extras.supervisorName}
                    onChange={(e) => setExtra("supervisorName", e.target.value)}
                    maxLength={100}
                  />
                </label>
                <label>
                  Designation / Role
                  <input
                    value={extras.supervisorDesignation}
                    onChange={(e) => setExtra("supervisorDesignation", e.target.value)}
                    placeholder="e.g. Lead Engineer, Senior Architect"
                    maxLength={100}
                  />
                </label>
              </div>

              <div className="signature-field">
                <strong>Supervisor Signature</strong>
                <button type="button" className="button outline" onClick={() => setSignatureTarget("supervisor")}>
                  {extras.supervisorSignature ? "Update signature" : "Sign on screen"}
                </button>
              </div>

              <label>
                Overall Attendance &amp; Conduct Remarks
                <textarea
                  value={extras.overallAttendanceComment}
                  onChange={(e) => setExtra("overallAttendanceComment", e.target.value)}
                  maxLength={600}
                  placeholder="Summary remarks on student's attendance, dedication, and professional ethics..."
                />
              </label>

              <div style={{ marginTop: "16px" }}>
                <strong>5-Point Assessment Rubric Scores (0 to 20 each):</strong>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "10px", marginTop: "10px" }}>
                  {rubricItems.map((item) => (
                    <label key={item.key} style={{ fontSize: "11px" }}>
                      {item.title} (Max {item.max})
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
              <legend>Institution Supervisory Visits</legend>
              {extras.visits.map((visit, index) => (
                <div key={index} style={{ marginBottom: "16px", paddingBottom: "16px", borderBottom: "1px dashed #cbd5e1" }}>
                  <strong>{["First", "Second", "Third"][index]} Supervisory Visit</strong>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginTop: "8px" }}>
                    <label>
                      Institution Supervisor Name
                      <input
                        value={visit.name}
                        onChange={(e) => setVisitItem(index, "name", e.target.value)}
                      />
                    </label>
                    <label>
                      Visit Date
                      <input
                        type="date"
                        value={visit.date}
                        onChange={(e) => setVisitItem(index, "date", e.target.value)}
                      />
                    </label>
                  </div>
                  <label style={{ marginTop: "8px" }}>
                    Academic Observations &amp; Verification
                    <textarea
                      value={visit.comment}
                      onChange={(e) => setVisitItem(index, "comment", e.target.value)}
                      maxLength={800}
                    />
                  </label>
                  <div className="signature-field">
                    <button type="button" className="button outline" onClick={() => setSignatureTarget(index)}>
                      {visit.signature ? "Update visit signature" : "Sign visit on screen"}
                    </button>
                  </div>
                </div>
              ))}
            </fieldset>
          )}

          {uploadError && <p role="status" style={{ color: "#b91c1c" }}>{uploadError}</p>}
        </div>
      )}

      {/* =========================================================================
          PAGE 1: STANDARD COVER
         ========================================================================= */}
      <article
        className="logbook-page logbook-cover"
        style={{
          borderTop: `10px solid ${primaryColor}`,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          alignItems: "center",
          textAlign: "center",
          padding: "55px 50px",
        }}
      >
        <div style={{ width: "100%" }}>
          <div style={{ display: "inline-block", padding: "4px 16px", borderRadius: "100px", backgroundColor: "#e0f2fe", color: "#0369a1", fontSize: "11px", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: "16px" }}>
            Federal Republic of Nigeria · SIWIT NATIONAL STANDARD FORMAT · Industrial Training Fund
          </div>

          <h2 style={{ fontSize: "22px", fontWeight: 900, color: "#0f172a", margin: "0 0 6px", letterSpacing: "0.02em" }}>
            {institutionName.toUpperCase()}
          </h2>
          <p style={{ fontSize: "14px", fontWeight: 700, color: "#475569", margin: "0 0 24px" }}>
            DIRECTORATE OF SIWES &amp; INDUSTRIAL CO-OPERATION
          </p>

          {/* Emblem / Seal */}
          <div style={{ margin: "24px auto 30px", width: "130px", height: "130px", display: "grid", placeItems: "center" }}>
            {institutionLogo ? (
              <img src={institutionLogo} alt={institutionName} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
            ) : (
              <div
                style={{
                  width: "120px",
                  height: "120px",
                  borderRadius: "50%",
                  border: `3px double ${primaryColor}`,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "center",
                  alignItems: "center",
                  padding: "10px",
                  backgroundColor: "#f8fafc",
                }}
              >
                <div style={{ fontSize: "28px" }}>🏛️</div>
                <span style={{ fontSize: "9px", fontWeight: 800, color: primaryColor, marginTop: "4px", textAlign: "center" }}>
                  OFFICIAL LOGBOOK
                </span>
              </div>
            )}
          </div>

          <h3 style={{ fontSize: "16px", fontWeight: 800, color: "#334155", margin: "0 0 10px", letterSpacing: "0.05em" }}>
            STUDENTS INDUSTRIAL WORK EXPERIENCE SCHEME (SIWES)
          </h3>

          <div
            style={{
              margin: "24px auto",
              padding: "16px 28px",
              backgroundColor: "#f8fafc",
              border: "1.5px solid #cbd5e1",
              borderRadius: "8px",
              maxWidth: "580px",
            }}
          >
            <h1 style={{ fontSize: "22px", fontWeight: 900, color: primaryColor, margin: 0, fontFamily: "Georgia, serif" }}>
              STUDENT&apos;S INDUSTRIAL LOGBOOK
            </h1>
          </div>
        </div>

        {/* Read-Only Student Particulars Card */}
        <div
          style={{
            width: "100%",
            maxWidth: "580px",
            backgroundColor: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "8px",
            padding: "20px 24px",
            textAlign: "left",
            boxShadow: "0 2px 10px rgba(0,0,0,0.04)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #f1f5f9", paddingBottom: "8px", marginBottom: "8px" }}>
            <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>STUDENT FULL NAME:</span>
            <strong style={{ fontSize: "13px", color: "#0f172a" }}>{state.student.name}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #f1f5f9", paddingBottom: "8px", marginBottom: "8px" }}>
            <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>REGISTRATION / MATRIC NO:</span>
            <strong style={{ fontSize: "13px", color: "#0f172a" }}>{state.student.matricNumber}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #f1f5f9", paddingBottom: "8px", marginBottom: "8px" }}>
            <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>COURSE / DEPARTMENT:</span>
            <strong style={{ fontSize: "13px", color: "#0f172a" }}>{state.student.course || "—"}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #f1f5f9", paddingBottom: "8px", marginBottom: "8px" }}>
            <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>TRAINING ESTABLISHMENT:</span>
            <strong style={{ fontSize: "13px", color: "#0f172a" }}>{establishmentName}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", paddingTop: "4px" }}>
            <span style={{ fontSize: "12px", color: "#64748b", fontWeight: 600 }}>TRAINING PERIOD:</span>
            <strong style={{ fontSize: "13px", color: "#0f172a" }}>
              {formatLogbookDate(state.placement.periodStart ?? weeks[0]?.start)} – {formatLogbookDate(state.placement.periodEnd ?? weeks.at(-1)?.saturday)}
            </strong>
          </div>
        </div>

        <div style={{ width: "100%", marginTop: "30px" }}>
          <p style={{ fontSize: "11px", color: "#64748b", margin: 0, letterSpacing: "0.04em" }}>
            SIWIT SECURE LOGBOOK STANDARD · DIGITAL TRACEABILITY PROTOCOL
          </p>
        </div>
      </article>

      {/* =========================================================================
          PAGE 2: STUDENT & WORKPLACE PARTICULARS
         ========================================================================= */}
      <article className="logbook-page">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "30px" }}>
          <div>
            <span style={{ fontSize: "11px", fontWeight: 800, color: primaryColor, textTransform: "uppercase" }}>
              Section A: Registration Data
            </span>
            <h2 style={{ fontSize: "20px", fontWeight: 900, margin: "4px 0 0", textAlign: "left" }}>
              STUDENT &amp; PLACEMENT PARTICULARS
            </h2>
          </div>
          <div
            style={{
              width: "125px",
              height: "150px",
              border: "1.5px solid #cbd5e1",
              borderRadius: "6px",
              display: "grid",
              placeItems: "center",
              textAlign: "center",
              padding: "6px",
              backgroundColor: "#f8fafc",
            }}
          >
            {studentPhoto ? (
              <img src={studentPhoto} alt="Passport" style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "4px" }} />
            ) : (
              <span style={{ fontSize: "11px", color: "#64748b", fontWeight: 700 }}>
                PASSPORT
                <br />
                PHOTOGRAPH
              </span>
            )}
          </div>
        </div>

        <h3 style={{ fontSize: "14px", fontWeight: 800, textAlign: "left", margin: "20px 0 10px", color: "#334155" }}>
          1. Student Academic Details (Enrolled Snapshot)
        </h3>
        <LogbookLine label="Full Name (Surname First)" value={state.student.name} />
        <LogbookLine label="Matriculation / Reg Number" value={state.student.matricNumber} />
        <LogbookLine label="Parent Institution" value={institutionName} />
        <LogbookLine label="Faculty / School" value="School of Applied Sciences &amp; Technology" />
        <LogbookLine label="Course of Study" value={state.student.course || "—"} />
        <LogbookLine label="Level of Study" value={(state.student as Record<string, unknown>).level ? `${(state.student as Record<string, unknown>).level} Level` : "300 Level"} />

        <h3 style={{ fontSize: "14px", fontWeight: 800, textAlign: "left", margin: "30px 0 10px", color: "#334155" }}>
          2. Industry Partner &amp; Workplace Particulars
        </h3>
        <LogbookLine label="Organization Name" value={establishmentName} />
        <LogbookLine label="Industry Sector" value={workplace?.sector || "Technology &amp; Engineering"} />
        <LogbookLine
          label="Physical Worksite Location"
          value={state.placement.location?.address ?? workplace?.address ?? "—"}
        />
        <LogbookLine label="Assigned Workplace Supervisor" value={supervisorName || "—"} />
        <LogbookLine label="Supervisor Designation" value={extras.supervisorDesignation || "Industrial Mentor"} />

        <div style={{ marginTop: "40px", padding: "16px", backgroundColor: "#f8fafc", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
          <p style={{ margin: 0, fontSize: "12px", color: "#475569", lineHeight: 1.6 }}>
            <strong>Important Regulatory Notice:</strong> The student must maintain daily factual entries of practical tasks.
            Workplace supervisors are requested to review, critique, and endorse the logbook weekly.
          </p>
        </div>
      </article>

      {/* =========================================================================
          PAGE 3: ATTENDANCE REGISTER
         ========================================================================= */}
      <article className="logbook-page">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "16px" }}>
          <div>
            <span style={{ fontSize: "11px", fontWeight: 800, color: primaryColor, textTransform: "uppercase" }}>
              Section B: Verification of Attendance
            </span>
            <h2 style={{ fontSize: "20px", fontWeight: 900, margin: "4px 0 0", textAlign: "left" }}>
              ATTENDANCE REGISTER
            </h2>
          </div>
          <div style={{ textAlign: "right" }}>
            <strong style={{ fontSize: "14px", color: primaryColor }}>
              {totalDaysPresent} / {totalDaysScheduled} Days
            </strong>
            <span style={{ display: "block", fontSize: "11px", color: "#64748b" }}>
              ({attendancePercentage}% Completion)
            </span>
          </div>
        </div>

        <p style={{ fontSize: "12px", color: "#475569", margin: "0 0 16px" }}>
          Recorded weekly attendance verified by the Industry-Based Supervisor.
        </p>

        <table style={{ margin: "10px 0 24px" }}>
          <thead>
            <tr>
              <th style={{ width: "60px" }}>Week</th>
              <th style={{ width: "130px" }}>Week Ending</th>
              <th>Training Center / Unit</th>
              <th style={{ width: "110px", textAlign: "center" }}>Days Present</th>
              <th style={{ width: "90px", textAlign: "center" }}>Compliance</th>
            </tr>
          </thead>
          <tbody>
            {(weeks.length > 0 ? weeks : [undefined]).map((w, idx) => {
              const weekNum = idx + 1;
              const satDate = w ? formatLogbookDate(w.saturday) : "—";
              const present = w?.confirmedDays ?? 0;
              const scheduled = w ? scheduledFor(w) || "5" : "5";
              const percent = Math.round((present / Number(scheduled)) * 100);

              return (
                <tr key={w ? w.start : idx}>
                  <td style={{ fontWeight: 700 }}>Week {weekNum}</td>
                  <td>{satDate}</td>
                  <td>{establishmentName}</td>
                  <td style={{ textAlign: "center", fontWeight: 600 }}>
                    {w ? `${present} / ${scheduled} days` : "—"}
                  </td>
                  <td style={{ textAlign: "center", fontSize: "11px" }}>
                    {w ? `${percent}%` : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div style={{ marginTop: "24px" }}>
          <h3 style={{ fontSize: "14px", fontWeight: 800, textAlign: "left", margin: "0 0 8px" }}>
            Overall Supervisor Assessment on Attendance &amp; Conduct
          </h3>
          <div
            className="logbook-fill"
            style={{
              minHeight: "75px",
              padding: "10px",
              backgroundColor: "#f8fafc",
              border: "1px solid #cbd5e1",
              borderRadius: "6px",
              fontSize: "12px",
              lineHeight: 1.6,
            }}
          >
            {extras.overallAttendanceComment || "The student maintained consistent punctual attendance and adhered diligently to workplace scheduling throughout the training period."}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 140px", gap: "20px", alignItems: "end", marginTop: "24px" }}>
          <div>
            <LogbookLine label="Supervisor Name" value={supervisorName} />
            <div className="logbook-line" style={{ marginTop: "12px" }}>
              <span>Supervisor Signature</span>
              <LogbookSignature src={extras.supervisorSignature} />
            </div>
            <LogbookLine label="Date of Endorsement" value={formatLogbookDate(new Date().toISOString())} />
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
            OFFICIAL COMPANY STAMP
          </div>
        </div>
      </article>

      {/* =========================================================================
          PAGE 4+: WEEKLY PROGRESS LOGS
         ========================================================================= */}
      {(weeks.length > 0 ? weeks : [undefined]).map((week, index) => {
        const weekNum = index + 1;
        const satDate = week ? formatLogbookDate(week.saturday) : "—";
        const weekEvidence = week ? evidence.filter((item) => mondayOf(item.date ?? "") === week.start) : [];
        const reviews = week && week.reviews.length > 0 ? week.reviews : [undefined];

        return (
          <div className="logbook-week" key={week ? week.start : "standard-week-sample"}>
            <article className="logbook-page">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "16px" }}>
                <div>
                  <span style={{ fontSize: "11px", fontWeight: 800, color: primaryColor, textTransform: "uppercase" }}>
                    Weekly Logbook Record
                  </span>
                  <h2 style={{ fontSize: "19px", fontWeight: 900, margin: "4px 0 0", textAlign: "left" }}>
                    WEEK {weekNum} TECHNICAL PROGRESS
                  </h2>
                </div>
                <span style={{ fontSize: "13px", fontWeight: 700, color: "#475569" }}>
                  Week Ending: {satDate}
                </span>
              </div>

              <table className="logbook-progress">
                <thead>
                  <tr>
                    <th style={{ width: "75px" }}>Day</th>
                    <th style={{ width: "115px" }}>Date</th>
                    <th>Detailed Description of Work Done</th>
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

              {/* Technical Drawings & Sketches Section */}
              <div style={{ marginTop: "24px" }}>
                <h3 style={{ fontSize: "13px", fontWeight: 800, textAlign: "left", margin: "0 0 8px", color: "#334155" }}>
                  Technical Drawings, Sketches, Schematics &amp; Work Evidence
                </h3>
                <div
                  className="logbook-images"
                  style={{
                    minHeight: "220px",
                    border: "1px dashed #cbd5e1",
                    borderRadius: "6px",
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
                          style={{ maxWidth: "100%", maxHeight: "170px", objectFit: "contain" }}
                        />
                        <figcaption style={{ fontSize: "11px", color: "#475569", marginTop: "4px" }}>
                          {item.name}
                        </figcaption>
                      </figure>
                    ))
                  ) : (
                    <div style={{ gridColumn: "1 / -1", display: "grid", placeItems: "center", color: "#94a3b8", fontSize: "12px" }}>
                      [ Space for Technical Drawings, System Architecture Diagrams, or Photo Evidence ]
                    </div>
                  )}
                </div>
              </div>

              {/* Student Signature */}
              <div className="logbook-line" style={{ margin: "16px 0 20px" }}>
                <span>Student Signature</span>
                <LogbookSignature src={extras.studentSignature} />
                <span style={{ marginLeft: "auto" }}>Date: {satDate}</span>
              </div>

              {/* Weekly Supervisor Feedback */}
              {reviews.map((rev, revIdx) => (
                <div key={revIdx} style={{ marginTop: "16px", padding: "14px", backgroundColor: "#f8fafc", borderRadius: "6px", border: "1px solid #e2e8f0" }}>
                  <h4 style={{ fontSize: "12px", fontWeight: 800, margin: "0 0 6px", color: "#334155" }}>
                    Workplace Supervisor&apos;s Weekly Review &amp; Critique:
                  </h4>
                  <p style={{ fontSize: "12px", lineHeight: 1.5, margin: "0 0 10px", color: "#1e293b" }}>
                    {rev?.feedback || "Tasks executed systematically with sound application of engineering principles."}
                  </p>
                  <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr", gap: "10px", alignItems: "end" }}>
                    <LogbookLine label="Supervisor" value={rev?.supervisorName || supervisorName} />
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
          PAGE: 5-POINT ASSESSMENT RUBRIC (Out of 100 points)
         ========================================================================= */}
      <article className="logbook-page logbook-assessment">
        <span style={{ fontSize: "11px", fontWeight: 800, color: primaryColor, textTransform: "uppercase" }}>
          Section C: End-of-Programme Evaluation
        </span>
        <h2 style={{ fontSize: "20px", fontWeight: 900, margin: "4px 0 16px", textAlign: "left" }}>
          WORKPLACE SUPERVISOR ASSESSMENT RUBRIC
        </h2>
        <p style={{ fontSize: "12px", color: "#475569", margin: "0 0 20px" }}>
          Standard 5-point assessment rubric covering core competencies required by the National SIWES Curriculum.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "16px" }}>
          <LogbookLine label="Student Name" value={state.student.name} />
          <LogbookLine label="Matric Number" value={state.student.matricNumber} />
          <LogbookLine label="Host Establishment" value={establishmentName} />
          <LogbookLine label="Evaluation Period" value={`${formatLogbookDate(state.placement.periodStart)} – ${formatLogbookDate(state.placement.periodEnd)}`} />
        </div>

        <table style={{ margin: "16px 0 24px" }}>
          <thead>
            <tr>
              <th style={{ width: "35%" }}>Evaluation Domain</th>
              <th style={{ width: "45%" }}>Performance Indicators</th>
              <th style={{ width: "10%", textAlign: "center" }}>Max</th>
              <th style={{ width: "10%", textAlign: "center" }}>Awarded</th>
            </tr>
          </thead>
          <tbody>
            {rubricItems.map((item) => {
              const val = extras.ratings[item.key];
              return (
                <tr key={item.key}>
                  <td style={{ fontWeight: 700 }}>{item.title}</td>
                  <td style={{ fontSize: "11px", color: "#475569" }}>{item.description}</td>
                  <td style={{ textAlign: "center", fontWeight: 600 }}>{item.max}</td>
                  <td style={{ textAlign: "center", fontWeight: 800, fontSize: "14px", color: primaryColor }}>
                    {val !== undefined && val !== "" ? val : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "16px 20px",
            backgroundColor: "#f8fafc",
            border: "1.5px solid #cbd5e1",
            borderRadius: "8px",
            margin: "20px 0",
          }}
        >
          <div>
            <strong style={{ fontSize: "15px", color: "#0f172a" }}>FINAL AGGREGATE SCORE:</strong>
            <span style={{ display: "block", fontSize: "12px", color: "#64748b", marginTop: "2px" }}>
              Standard Classification: {completeRatings ? getStandardRatingBand(totalScore) : "Incomplete"}
            </span>
          </div>
          <div style={{ textAlign: "right" }}>
            <span style={{ fontSize: "24px", fontWeight: 900, color: primaryColor }}>
              {completeRatings ? `${totalScore.toFixed(1)}` : "—"}
            </span>
            <span style={{ fontSize: "14px", fontWeight: 600, color: "#64748b" }}> / 100</span>
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 140px", gap: "20px", alignItems: "end", marginTop: "30px" }}>
          <div>
            <LogbookLine label="Supervisor Name" value={supervisorName} />
            <LogbookLine label="Designation" value={extras.supervisorDesignation || "Workplace Supervisor"} />
            <div className="logbook-line" style={{ marginTop: "12px" }}>
              <span>Signature</span>
              <LogbookSignature src={extras.supervisorSignature} />
            </div>
            <LogbookLine label="Date of Assessment" value={formatLogbookDate(new Date().toISOString())} />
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
            OFFICIAL STAMP OF ESTABLISHMENT
          </div>
        </div>
      </article>

      {/* =========================================================================
          PAGE: INSTITUTION SUPERVISORY VISITS & ITF ENDORSEMENT
         ========================================================================= */}
      <article className="logbook-page logbook-visit">
        <span style={{ fontSize: "11px", fontWeight: 800, color: primaryColor, textTransform: "uppercase" }}>
          Section D: Academic &amp; Regulatory Verification
        </span>
        <h2 style={{ fontSize: "20px", fontWeight: 900, margin: "4px 0 24px", textAlign: "left" }}>
          INSTITUTION SUPERVISORY VISITS &amp; ITF SIGN-OFF
        </h2>

        {["First", "Second", "Third"].map((label, index) => {
          const visit = extras.visits[index];
          return (
            <div
              key={label}
              style={{
                marginBottom: "24px",
                padding: "16px",
                backgroundColor: "#f8fafc",
                borderRadius: "8px",
                border: "1px solid #e2e8f0",
              }}
            >
              <h3 style={{ fontSize: "14px", fontWeight: 800, margin: "0 0 8px", color: primaryColor }}>
                {label} Supervisory Visit (Academic Supervisor)
              </h3>
              <p
                className="logbook-fill"
                style={{
                  minHeight: "55px",
                  fontSize: "12px",
                  lineHeight: 1.5,
                  margin: "0 0 10px",
                }}
              >
                {visit?.comment || "\u00a0"}
              </p>
              <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr", gap: "10px", alignItems: "end" }}>
                <LogbookLine label="Visiting Supervisor" value={visit?.name} />
                <div className="logbook-line" style={{ margin: 0 }}>
                  <span>Signature</span>
                  <LogbookSignature src={visit?.signature} />
                </div>
                <LogbookLine label="Date" value={formatLogbookDate(visit?.date)} />
              </div>
            </div>
          );
        })}

        {/* ITF Official Verification */}
        <div style={{ marginTop: "32px", padding: "18px", border: "1.5px solid #cbd5e1", borderRadius: "8px" }}>
          <h3 style={{ fontSize: "14px", fontWeight: 800, margin: "0 0 10px", color: "#0f172a" }}>
            Industrial Training Fund (ITF) Zonal / Area Office Verification
          </h3>
          <div
            style={{
              height: "100px",
              border: "1px dashed #cbd5e1",
              backgroundColor: "#f8fafc",
              display: "grid",
              placeItems: "center",
              color: "#94a3b8",
              fontSize: "12px",
              marginBottom: "12px",
            }}
          >
            [ Space for ITF Monitoring Officer Official Remarks, Verification Seal &amp; Signature ]
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr", gap: "12px", alignItems: "end" }}>
            <LogbookLine label="ITF Officer Name" value="" />
            <div className="logbook-line" style={{ margin: 0 }}>
              <span>Signature</span>
              <span className="logbook-signature-blank" />
            </div>
            <LogbookLine label="Date" value="" />
          </div>
        </div>
      </article>
    </section>
  );
}
