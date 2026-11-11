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
  calculateRatingBand,
} from "./template-types";

type CaritasExtras = {
  studentSignature: string;
  supervisorName: string;
  supervisorSignature: string;
  scheduledDays: Record<string, string>;
  organisationSize: string;
  organisationJobs: string;
  organisationDescription: string;
  organisationChart: string;
  overallComment: string;
  ratings: Record<string, string>;
  visits: LogbookVisit[];
};

const emptyExtras: CaritasExtras = {
  studentSignature: "",
  supervisorName: "",
  supervisorSignature: "",
  scheduledDays: {},
  organisationSize: "",
  organisationJobs: "",
  organisationDescription: "",
  organisationChart: "",
  overallComment: "",
  ratings: {},
  visits: [blankLogbookVisit(), blankLogbookVisit(), blankLogbookVisit()],
};

const storageKey = "siwit-caritas-logbook-v1";
const visitLabels = ["First", "Second", "Third"] as const;

const ratingRows = [
  { key: "attendance", label: "Attendance", max: 10 },
  { key: "punctuality", label: "Punctuality", max: 10 },
  { key: "output", label: "Work output", max: 10 },
  { key: "quality", label: "Quality of work (thoroughness, neatness and accuracy)", max: 10 },
  { key: "general", label: "Knowledge of job: general", max: 5 },
  { key: "technical", label: "Knowledge of job: technical", max: 5 },
  { key: "learning", label: "Willingness to learn", max: 10 },
  { key: "qualities", label: "Personal qualities (appearance, sociability, leadership and integrity)", max: 5 },
  { key: "discipline", label: "Discipline", max: 5 },
  { key: "cooperation", label: "Co-operation with associates", max: 10 },
  { key: "dependability", label: "Dependability", max: 10 },
  { key: "initiative", label: "Initiative and earnestness in seeking increased responsibilities", max: 10 },
] as const;

const itfOffices = [
  { id: 1, name: "ITF Office Complex Jos", details: "Miago Road (Opposite State Law Cost Building PMB 2199, Jos Plateau State. Tel: 073-465297, 461731, 462738, 464490)" },
  { id: 2, name: "ITF Area Office Kano", details: "120/124 kawaji Layout Off Hadeja Road, PMB 3241, Kano, Kano State. Tel: 064-649132" },
  { id: 3, name: "ITF Area Office Uyo", details: "Industrial Training Fund (ITF), Uyo Akwa Ibom State, PMB 1156, Uyo. Tel: 065-2195/200687" },
  { id: 4, name: "Corporate Headquarter Abuja", details: "Plot No. 440, Area A5, Maitama District, PMB 126, Abuja. Tel: 09-2342073" },
  { id: 5, name: "ITF Area Office Maiduguri", details: "Federal Secretariat, 1st Floor, Jos Road, Near Borno Express Terminal, PMB 1010. Tel: 076-231004" },
  { id: 6, name: "ITF Area Office Minna", details: "Mohammed K. Befu, Off Shiroro Hotel Road, PMB 158, Minna Niger State. Tel: 066-224717" },
  { id: 7, name: "ITF Area Office Kaduna", details: "ITF House, Plot 15, ITF Avenue Behind ABG Electronics Factory, Tudun Wada Pan Byo-pass, PMB 2163, Kaduna. Tel: 062-235422/235423" },
  { id: 8, name: "ITD Area Office Katsina", details: "Quetsen-ma Road, Off Katsina Steel, Guest House, PMB 2157, Katsina State. Tel: 065-34246" },
  { id: 9, name: "ITF Area Office Sokoto", details: "Off Kalambama Road, Behind Sokoto Foam Factory, PMB 2272, Sokoto. Tel: 060-231014" },
  { id: 10, name: "ITF Area Office Makurdi", details: "Behind UTCT, New Bridge Road, PMB 102050, Makurdi, Benue State. Tel: 044-531050" },
  { id: 11, name: "ITF Area Office Aba", details: "Ogbo Hill, No. 6 Omike Street Layout, Off Omoba Road, PMB 7017, Abia State. Tel: 082-221168/224022" },
  { id: 12, name: "ITF Area Office Calabar", details: "Block 'G' Northern Ind., Ikot Ansa, Murtala High Way, PMB 1301, Calabar, Cross River. Tel: 087-220190" },
  { id: 13, name: "Industrial Skills Training Center (ISTC) Ikeja", details: "Olorunfemi Street Olusosun, Oregun, Ikeja Behind Philips Factory, PMB 12660, Ojota, Lagos" },
  { id: 14, name: "ITF Area Office Ibadan", details: "Queen Elizabeth Road, PMB 5119 Agodi, Ibadan, Oyo State. Tel: 02-711136/711362" },
  { id: 15, name: "ITF Center for Excellence Jos", details: "Bukuru Road (Former Coca-Cola Premises), PMB 2199, Jos, Plateau State. Tel: 073-280613" },
  { id: 16, name: "ITF Instructor Training Center Kano", details: "Donayi/Challawa Road, PMB 3222, Kano. Tel: 064-66121" },
  { id: 17, name: "ITF Area Office Port Harcourt", details: "Plot 101, Trans-Amadi Industrial Layout, PMB 5765, P.H. Rivers State. Tel: 084-334871/334640" },
  { id: 18, name: "ITF Area Office Akure", details: "Old Owo-Ado, Ekiti Road, PMB 646, Akure, Ondo State. Tel: 034-242833" },
  { id: 19, name: "ITF Area Office Lagos", details: "Olusosun Oregun Road, Behind Philip Factory, PMB 12660 Ojota, Ikeja, Lagos State. Tel: 01-4964733" },
  { id: 20, name: "ITF Area Office Benin", details: "No. 180 Ekenwan Road, Opp. Bendel Wood Industry Limited, P.O. Box 831, Benin, Edo State. Tel: 052-257154" },
  { id: 21, name: "ITF Area Office Abuja", details: "Old Secretariat Block D, Room 230/331, PMB 126 Garki, Abuja. Tel: 09-2342073" },
  { id: 22, name: "ITF Area Office Enugu", details: "Kilometer 12/12 Abakaliki Express Way, Emene Industrial Layout, PMB 01007 Enugu, Enugu State. Tel: 042-256712" },
  { id: 23, name: "ITF Area Office Bauchi", details: "Gombe Road, PMB 0270 Bauchi, Bauchi State. Tel: 077-543363" },
  { id: 24, name: "ITF Area Office Ilorin", details: "Asa Dam Road, P.O. Box 655 Ilorin, Kwara State. Tel: 031-222914" },
  { id: 25, name: "ITF Area Office Abeokuta", details: "2nd Floor Federal Secretariat, Ogun State" },
  { id: 26, name: "ITF Area Office Yola", details: "26 Ahmadu Bello Way, PMB 2200 Jimeta, Yola, Adamawa State. Tel: 075-625585" },
];

export default function CaritasLogbook({
  state,
  workplace,
  evidence,
  studentPhoto,
  institutionLogo,
  role,
  readonly = false,
}: LogbookRendererProps) {
  const [extras, setExtras] = useState<CaritasExtras>(emptyExtras);
  const [loaded, setLoaded] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [signatureTarget, setSignatureTarget] = useState<"student" | "supervisor" | number | null>(null);

  const recordKey = state.placement.id
    ? `${storageKey}-${state.student.email}-${state.placement.id}`
    : `${storageKey}-${state.student.email}`;

  const establishmentName = state.placement.snapshot?.businessName ?? workplace?.name ?? "—";
  const supervisorName = state.placement.supervisorName ?? extras.supervisorName;

  useEffect(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(recordKey) ?? "null") as Partial<CaritasExtras> | null;
      if (parsed && typeof parsed === "object") {
        setExtras({
          ...emptyExtras,
          ...parsed,
          visits: [0, 1, 2].map((idx) => ({ ...blankLogbookVisit(), ...parsed.visits?.[idx] })),
        });
      } else {
        const fallback = JSON.parse(localStorage.getItem("siwit-typed-logbook-v1") ?? "null") as Partial<CaritasExtras> | null;
        if (fallback && typeof fallback === "object") {
          setExtras({
            ...emptyExtras,
            ...fallback,
            visits: [0, 1, 2].map((idx) => ({ ...blankLogbookVisit(), ...fallback.visits?.[idx] })),
            supervisorName: state.placement.supervisorName ?? fallback.supervisorName ?? "",
          });
        } else {
          setExtras({ ...emptyExtras, supervisorName: state.placement.supervisorName ?? "" });
        }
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
        setUploadError("Browser storage is full. Updates might not persist across sessions.");
      }
    }
  }, [extras, loaded, readonly, recordKey]);

  const weeks = useMemo(
    () => workedWeeks(state.entries, state.checkIns, state.weeklyReviews),
    [state.entries, state.checkIns, state.weeklyReviews]
  );

  const trainingActivities = state.placement.snapshot?.trainingActivities?.join(", ") ?? "";

  const scheduledFor = (week: WorkedWeek) => {
    const typed = extras.scheduledDays[week.start];
    if (typed !== undefined && typed !== "") return typed;
    const derived = scheduledDayCount(week, state.placement.scheduledDays, state.placement.periodStart, state.placement.periodEnd);
    return derived > 0 ? String(derived) : "";
  };

  const centerForDate = (date: string) => {
    const prior = state.centerHistory?.find(
      (item) => (!item.selectedAt || item.selectedAt <= date) && date <= item.endedAt
    );
    return prior
      ? state.workplaces.find((item) => item.id === prior.workplaceId)?.name ?? "Previous establishment"
      : workplace?.name ?? "";
  };

  const totalScore = ratingRows.reduce((sum, r) => {
    const val = extras.ratings[r.key];
    return sum + (val === "" || val === undefined ? 0 : Number(val));
  }, 0);

  const completeRatings = ratingRows.every((r) => extras.ratings[r.key] !== undefined && extras.ratings[r.key] !== "");

  const setExtra = <K extends keyof CaritasExtras>(key: K, value: CaritasExtras[K]) =>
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

  // Supervisor Questions View (When supervisor role is active and not in readonly print mode)
  if (role === "supervisor" && !readonly) {
    return (
      <section className="supervisor-questions" aria-label="Workplace supervisor student assessment">
        {signatureTarget !== null && (
          <SignaturePad
            label="Workplace supervisor signature"
            onSave={handleSaveSignature}
            onClose={() => setSignatureTarget(null)}
          />
        )}
        <div className="logbook-controls">
          <div>
            <span className="eyebrow">WORKPLACE SUPERVISOR</span>
            <h2>Student assessment</h2>
            <p>
              Record your attendance assessment and end-of-programme scores. These details appear in the student&apos;s
              completed logbook.
            </p>
          </div>
        </div>
        <div className="logbook-edit supervisor-answer-form">
          <fieldset>
            <legend>Supervisor details and attendance</legend>
            <label>
              Supervisor name
              <input
                value={state.placement.supervisorName ?? extras.supervisorName}
                readOnly={!!state.placement.supervisorName}
                onChange={(event) => setExtra("supervisorName", event.target.value)}
                maxLength={100}
              />
            </label>
            <div className="signature-field">
              <strong>Add your signature</strong>
              <button type="button" className="button outline" onClick={() => setSignatureTarget("supervisor")}>
                {extras.supervisorSignature ? "Sign again" : "Sign on screen"}
              </button>
            </div>
            <label>
              How would you describe the student&apos;s overall attendance?
              <textarea
                value={extras.overallComment}
                onChange={(event) => setExtra("overallComment", event.target.value)}
                maxLength={600}
              />
            </label>
            {weeks.map((week) => (
              <label key={week.start}>
                How many work days were scheduled for the week ending {formatLogbookDate(week.saturday)}?
                <input
                  type="number"
                  min="1"
                  max="7"
                  value={scheduledFor(week)}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (value === "" || /^[1-7]$/.test(value)) {
                      setExtra("scheduledDays", { ...extras.scheduledDays, [week.start]: value });
                    }
                  }}
                />
              </label>
            ))}
            {!weeks.length && (
              <p className="hint">Scheduled-day questions appear when the student records a training week.</p>
            )}
          </fieldset>
          <fieldset>
            <legend>End-of-programme assessment</legend>
            <p>Enter your own scores. Nothing is graded automatically.</p>
            {ratingRows.map((r) => (
              <label key={r.key}>
                {r.label} (0–{r.max})
                <input
                  type="number"
                  min="0"
                  max={r.max}
                  step="0.1"
                  value={extras.ratings[r.key] ?? ""}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (value === "" || (Number(value) >= 0 && Number(value) <= r.max)) {
                      setExtra("ratings", { ...extras.ratings, [r.key]: value });
                    }
                  }}
                />
              </label>
            ))}
          </fieldset>
          {uploadError && <p role="status">{uploadError}</p>}
        </div>
        <p className="hint">
          Answers save in this browser for the demo. Weekly remarks, signatures and review dates are recorded in Students
          &amp; attendance and appear in the student&apos;s printed logbook.
        </p>
      </section>
    );
  }

  // Weeks for attendance grid (always 30 weeks representation)
  const attendanceWeeks = Array.from({ length: 30 }, (_, i) => {
    const weekNum = i + 1;
    const actualWeek = weeks[i];
    return {
      num: weekNum,
      label:
        weekNum === 1 ? "1st Week" :
        weekNum === 2 ? "2nd Week" :
        weekNum === 3 ? "3rd Week" :
        weekNum <= 20 ? `${weekNum}th Week` :
        weekNum === 21 ? "21th Week" : // Note: Scanned book has "21th", "22th", "23th"
        weekNum === 22 ? "22th Week" :
        weekNum === 23 ? "23th Week" :
        `${weekNum} Week`,
      data: actualWeek,
      confirmed: actualWeek?.confirmedDays,
      scheduled: actualWeek ? scheduledFor(actualWeek) : undefined,
    };
  });

  return (
    <section className="logbook-document caritas-logbook" aria-label="Official Caritas University SIWES Logbook">
      {/* Signature Modal */}
      {!readonly && signatureTarget !== null && (
        <SignaturePad
          label={
            signatureTarget === "student"
              ? "Student signature"
              : signatureTarget === "supervisor"
              ? "Industry-based supervisor signature"
              : `Institution supervisor visit ${Number(signatureTarget) + 1} signature`
          }
          onSave={handleSaveSignature}
          onClose={() => setSignatureTarget(null)}
        />
      )}

      {/* Screen Controls Bar */}
      {!readonly && (
        <div className="logbook-controls no-print">
          <div>
            <span className="eyebrow" style={{ color: "#b71c1c" }}>CARITAS UNIVERSITY · SIWES DIRECTORATE</span>
            <h2>Caritas University Log Book</h2>
            <p>
              Faithful digital implementation of the official Caritas University scanned log book (Amorji-Nike, Enugu).
              Student full name and matric number are strictly read-only.
            </p>
          </div>
          <button className="button dark" style={{ backgroundColor: "#c61d23", borderColor: "#b71c1c" }} onClick={() => window.print()}>
            Print / Save as PDF
          </button>
        </div>
      )}

      {/* Interactive Editing controls for various roles */}
      {!readonly && (
        <div className="logbook-edit no-print">
          {role === "student" && (
            <div className="signature-field">
              <strong>Student Signature</strong>
              <button type="button" className="button outline" onClick={() => setSignatureTarget("student")}>
                {extras.studentSignature ? "Sign again" : "Sign on screen"}
              </button>
              <small>Applied to your weekly progress and sketching reports.</small>
            </div>
          )}

          {role === "institution" && (
            <>
              <fieldset>
                <legend>Institution &amp; Placement Organization Details</legend>
                <label>
                  Organisation Size
                  <select
                    value={state.placement.snapshot?.organizationSize ?? extras.organisationSize}
                    onChange={(e) => setExtra("organisationSize", e.target.value)}
                  >
                    <option value="">Select size</option>
                    <option value="Large">Large</option>
                    <option value="Medium">Medium</option>
                    <option value="Small">Small</option>
                  </select>
                </label>
                <label>
                  Productions / Jobs Undertaken / Number of Employees
                  <textarea
                    value={extras.organisationJobs}
                    onChange={(e) => setExtra("organisationJobs", e.target.value)}
                    maxLength={1000}
                    placeholder="Key jobs undertaken and employee breakdown..."
                  />
                </label>
                <label>
                  Organization Description
                  <textarea
                    value={extras.organisationDescription}
                    onChange={(e) => setExtra("organisationDescription", e.target.value)}
                    maxLength={1000}
                    placeholder="Description of organizational structure and departments..."
                  />
                </label>
                <label>
                  Organization Chart Note / Details
                  <textarea
                    value={extras.organisationChart}
                    onChange={(e) => setExtra("organisationChart", e.target.value)}
                    maxLength={1000}
                    placeholder="Text notes or hierarchical breakdown of the industry chart..."
                  />
                </label>
              </fieldset>

              {extras.visits.map((visit, index) => (
                <fieldset key={index}>
                  <legend>{["First", "Second", "Third"][index]} Institution Supervisor Visit</legend>
                  <label>
                    Supervisor Name
                    <input
                      value={visit.name}
                      onChange={(e) => setVisitItem(index, "name", e.target.value)}
                      maxLength={100}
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
                  <label>
                    General Comments
                    <textarea
                      value={visit.comment}
                      onChange={(e) => setVisitItem(index, "comment", e.target.value)}
                      maxLength={800}
                    />
                  </label>
                  <div className="signature-field">
                    <strong>Visit Signature</strong>
                    <button type="button" className="button outline" onClick={() => setSignatureTarget(index)}>
                      {visit.signature ? "Update signature" : "Sign on screen"}
                    </button>
                  </div>
                </fieldset>
              ))}
            </>
          )}

          {uploadError && <p role="status" style={{ color: "#b71c1c" }}>{uploadError}</p>}
        </div>
      )}

      {/* =========================================================================
          PAGE 1: COVER (Faithful scanned red cover)
         ========================================================================= */}
      <article
        className="logbook-page logbook-cover"
        style={{
          backgroundColor: "#c61d23",
          color: "#ffffff",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "50px 45px",
          textAlign: "center",
          position: "relative",
        }}
      >
        <div style={{ width: "100%", marginTop: "10px" }}>
          <h2
            style={{
              color: "#ffffff",
              fontSize: "22px",
              fontWeight: 800,
              letterSpacing: "0.06em",
              margin: "0 0 4px",
              fontFamily: "'Arial Black', Impact, sans-serif",
              textTransform: "uppercase",
            }}
          >
            CARITAS UNIVERSITY AMORJI-NIKE
          </h2>
          <h3
            style={{
              color: "#ffffff",
              fontSize: "18px",
              fontWeight: 700,
              letterSpacing: "0.08em",
              margin: "0 0 10px",
              fontFamily: "'Arial Black', Impact, sans-serif",
            }}
          >
            ENUGU STATE
          </h3>
          <p
            style={{
              color: "#ffffff",
              fontSize: "13px",
              margin: "0 0 20px",
              fontWeight: 600,
              letterSpacing: "0.04em",
            }}
          >
            www.caritas.edu.ng
          </p>

          {/* School Shield / Emblem */}
          <div
            className="logbook-school-mark"
            style={{
              display: "flex",
              justifyContent: "center",
              margin: "20px auto 30px",
            }}
          >
            {institutionLogo ? (
              <img
                src={institutionLogo}
                alt="Caritas University Emblem"
                style={{ width: "160px", height: "180px", objectFit: "contain" }}
              />
            ) : (
              <span
                style={{
                  display: "block",
                  width: "160px",
                  height: "180px",
                  background: "url('/caritas-logbook-cover.jpg') -288px -176px / 661px 978px no-repeat",
                  clipPath: "polygon(2% 0, 98% 0, 98% 69%, 91% 84%, 77% 95%, 50% 100%, 23% 95%, 9% 84%, 2% 69%)",
                  filter: "drop-shadow(0 4px 10px rgba(0,0,0,0.35))",
                }}
                role="img"
                aria-label="Caritas University Emblem"
              />
            )}
          </div>

          {/* White Banner Box with Red Serif Text */}
          <div
            style={{
              backgroundColor: "#ffffff",
              padding: "16px 24px",
              margin: "20px auto",
              maxWidth: "580px",
              boxShadow: "0 4px 15px rgba(0,0,0,0.25)",
              border: "1px solid #ffffff",
            }}
          >
            <h1
              style={{
                color: "#c61d23",
                fontSize: "24px",
                fontWeight: 900,
                letterSpacing: "0.05em",
                margin: 0,
                fontFamily: "Georgia, 'Times New Roman', serif",
                textTransform: "uppercase",
              }}
            >
              STUDENTS&apos; TRAINING LOG BOOK
            </h1>
          </div>
        </div>

        {/* Read-Only Student Particulars on Cover */}
        <div
          style={{
            width: "100%",
            maxWidth: "580px",
            background: "rgba(255, 255, 255, 0.95)",
            color: "#1c242c",
            padding: "20px 24px",
            borderRadius: "4px",
            textAlign: "left",
            margin: "20px 0",
            boxShadow: "0 4px 12px rgba(0,0,0,0.2)",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #c5cdca", paddingBottom: "6px", marginBottom: "8px" }}>
            <span style={{ fontSize: "12px", color: "#555", fontWeight: 600 }}>STUDENT NAME (READ-ONLY):</span>
            <strong style={{ fontSize: "13px", fontWeight: 700 }}>{state.student.name}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #c5cdca", paddingBottom: "6px", marginBottom: "8px" }}>
            <span style={{ fontSize: "12px", color: "#555", fontWeight: 600 }}>MATRIC / REG NO. (READ-ONLY):</span>
            <strong style={{ fontSize: "13px", fontWeight: 700 }}>{state.student.matricNumber}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "1px solid #c5cdca", paddingBottom: "6px", marginBottom: "8px" }}>
            <span style={{ fontSize: "12px", color: "#555", fontWeight: 600 }}>COURSE OF STUDY:</span>
            <strong style={{ fontSize: "13px", fontWeight: 600 }}>{state.student.course || "Computer Science"}</strong>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", paddingTop: "4px" }}>
            <span style={{ fontSize: "12px", color: "#555", fontWeight: 600 }}>TRAINING ESTABLISHMENT:</span>
            <strong style={{ fontSize: "13px", fontWeight: 600 }}>{establishmentName}</strong>
          </div>
        </div>

        <div style={{ width: "100%", marginBottom: "15px" }}>
          <p
            style={{
              color: "#ffffff",
              fontSize: "15px",
              fontWeight: 800,
              letterSpacing: "0.06em",
              margin: 0,
              fontFamily: "'Arial Black', Impact, sans-serif",
              textTransform: "uppercase",
            }}
          >
            STUDENTS INDUSTRIAL WORKS EXPERIENCE SCHEME (SIWES)
          </p>
        </div>
      </article>

      {/* =========================================================================
          PAGE 2: TITLE PAGE
         ========================================================================= */}
      <article
        className="logbook-page"
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "center",
          textAlign: "center",
        }}
      >
        <div style={{ margin: "auto 0" }}>
          <h2
            style={{
              fontSize: "24px",
              fontWeight: 800,
              margin: "0 0 8px",
              fontFamily: "Georgia, 'Times New Roman', serif",
              letterSpacing: "0.04em",
            }}
          >
            CARITAS UNIVERSITY AMORJI NIKE
          </h2>
          <p style={{ fontSize: "15px", margin: "0 0 4px", fontWeight: 600 }}>PMB 01784, ENUGU.</p>
          <p style={{ fontSize: "16px", margin: "0 0 60px", fontWeight: 700, letterSpacing: "0.05em" }}>
            ENUGU STATE
          </p>

          <h3
            style={{
              fontSize: "17px",
              fontWeight: 800,
              margin: "0 0 12px",
              letterSpacing: "0.04em",
            }}
          >
            STUDENTS INDUSTRIAL WORK EXPERIENCE SCHEME
            <br />
            (SIWES)
          </h3>

          <div style={{ height: "80px" }} />

          <h1
            style={{
              fontSize: "26px",
              fontWeight: 900,
              letterSpacing: "0.06em",
              fontFamily: "Georgia, 'Times New Roman', serif",
              margin: 0,
            }}
          >
            STUDENT&apos;S TRAINING LOG BOOK
          </h1>
        </div>
      </article>

      {/* =========================================================================
          PAGE 3: INSTRUCTIONS (Numbered 1 in scanned book)
         ========================================================================= */}
      <article className="logbook-page">
        <h2 style={{ fontSize: "20px", fontWeight: 800, marginBottom: "24px" }}>THE LOG BOOK</h2>
        <p>
          This book is to assist the student to keep record of the training. it will show the departments and sections in
          which the student has worked and the period of time spent in each.
        </p>
        <p>
          the daily work carried out during the periods of training is to be recorded clearly with sketches and diagrams
          where applicable.
        </p>
        <p>
          student&apos;s are required to present the Log-book at intervals to the Industry-based Supervisor for assessment
          of content and progress. the supervisor can use any page for his comments where necessary.
        </p>
        <p>
          The training supervisor of Caritas University will check the log-book at regular intervals to ensure that the
          proper training is been received and record his comments on the paper provided for his purpose towards the end
          of the book.
        </p>
        <p>the ITF may use the last two pages for its official purposes.</p>

        <h3 style={{ fontSize: "16px", fontWeight: 800, marginTop: "40px", marginBottom: "16px" }}>
          CHANGE OF ATTACHMENT
        </h3>
        <p>
          A student is expected to start and finish his Industrial Training in one establishment. if it becomes
          absolutely necessary that he must change his place of attachment, the student should first secure permission
          in writing from the Careers Department. His application for change of place of attachment should indicate the
          name and address (not just Post Office Box) of the Company or Industry to which he wishes to transfer. Any
          attachment not properly authorized will be cancelled.
        </p>

        {state.centerHistory && state.centerHistory.length > 0 && (
          <div style={{ margin: "20px 0", padding: "12px", border: "1px dashed #7a888b" }}>
            <strong style={{ fontSize: "12px" }}>Recorded Attachment History:</strong>
            {state.centerHistory.map((center, idx) => (
              <LogbookLine
                key={idx}
                label={`Previous establishment ${idx + 1}`}
                value={state.workplaces.find((item) => item.id === center.workplaceId)?.name}
              />
            ))}
          </div>
        )}

        <h3
          style={{
            fontSize: "14px",
            fontWeight: 800,
            marginTop: "45px",
            marginBottom: "12px",
            textTransform: "lowercase",
            fontVariant: "small-caps",
          }}
        >
          special request for the industry-based supervisor:
        </h3>
        <p>
          Please read pages 5 and 6 of this log-book and number 1 of the attachment performance Evaluation Sheet and
          enter your assessment as required.
        </p>

        <div style={{ textAlign: "center", marginTop: "auto", paddingTop: "50px", fontSize: "14px" }}>1</div>
      </article>

      {/* =========================================================================
          PAGE 4: STUDENT'S PARTICULARS (Numbered 2 in scanned book)
         ========================================================================= */}
      <article className="logbook-page">
        <div
          className="logbook-passport"
          style={{
            width: "150px",
            height: "175px",
            border: "1.5px solid #222",
            margin: "0 auto 30px",
            display: "grid",
            placeItems: "center",
            textAlign: "center",
            padding: "8px",
          }}
        >
          {studentPhoto ? (
            <img src={studentPhoto} alt="Student Passport" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
            <span style={{ fontSize: "12px", fontWeight: 700, letterSpacing: "0.05em" }}>
              STUDENTS
              <br />
              PASSPORT
              <br />
              PHOTOGRAPH
            </span>
          )}
        </div>

        <h2 style={{ fontSize: "19px", fontWeight: 900, letterSpacing: "0.05em", marginBottom: "30px" }}>
          STUDENTS PARTICULARS
        </h2>

        <LogbookLine label="Name of Student (Surname First)" value={state.student.name} />
        <LogbookLine label="Registration No. of the Student" value={state.student.matricNumber} />
        <LogbookLine label="Institution" value="Caritas University" />
        <LogbookLine label="Course of Study" value={state.student.course || "—"} />
        <LogbookLine label="Year of Course" value={(state.student as Record<string, unknown>).level ? `${(state.student as Record<string, unknown>).level} Level` : "2026"} />
        <LogbookLine label="Name of Company/Establishment attached" value={establishmentName} />
        <LogbookLine label="Name of Industry-based Supervisor" value={supervisorName || "—"} />

        <div style={{ textAlign: "center", marginTop: "auto", paddingTop: "60px", fontSize: "14px" }}>2</div>
      </article>

      {/* =========================================================================
          PAGE 5: ORGANIZATION PROFILE (Numbered 3 in scanned book)
         ========================================================================= */}
      <article className="logbook-page">
        <h2 style={{ fontSize: "20px", fontWeight: 900, letterSpacing: "0.05em", marginBottom: "26px" }}>
          ORGANIZATION PROFILE
        </h2>

        <LogbookLine label="Names of Establishment" value={establishmentName} />
        <LogbookLine
          label="Location and Address (Street Number not P.O. Box)"
          value={state.placement.location?.address ?? workplace?.address ?? "—"}
        />

        <div style={{ margin: "24px 0 16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ fontWeight: 600, fontSize: "13px" }}>Size of Organization:</span>
            <div style={{ fontSize: "13px" }}>
              <strong>
                {state.placement.snapshot?.organizationSize || extras.organisationSize || "Large / Medium / Small"}
              </strong>
              <span style={{ fontSize: "11px", color: "#666", marginLeft: "10px" }}>(Delete all necessary)</span>
            </div>
          </div>
        </div>

        <h3 style={{ fontSize: "15px", fontWeight: 900, marginTop: "32px", marginBottom: "16px", letterSpacing: "0.04em" }}>
          PRODUCTIONS/JOBS UNDERTAKEN/NO. OF EMPLOYEES
        </h3>

        <p className="logbook-fill">
          {extras.organisationJobs || trainingActivities || "\u00a0"}
        </p>

        <h3 style={{ fontSize: "14px", fontWeight: 800, marginTop: "24px", marginBottom: "10px" }}>
          Description of Organization (with chart) or diagram on a separate sheet.
        </h3>
        <p className="logbook-fill">
          {extras.organisationDescription || workplace?.description || "\u00a0"}
        </p>

        <h3 style={{ fontSize: "14px", fontWeight: 800, marginTop: "24px", marginBottom: "10px" }}>
          Organization Chart
        </h3>
        <p className="logbook-fill">
          {extras.organisationChart || "\u00a0"}
        </p>

        <div style={{ textAlign: "center", marginTop: "auto", paddingTop: "50px", fontSize: "14px" }}>3</div>
      </article>

      {/* =========================================================================
          PAGE 6: ORGANIZATION CHART (Numbered 4 in scanned book)
         ========================================================================= */}
      <article className="logbook-page">
        <p style={{ fontSize: "15px", fontWeight: 700, margin: "0 0 24px", textAlign: "left" }}>
          The Student should draw the Organization Chart of the industry hereunder.
        </p>

        <div
          style={{
            width: "100%",
            height: "580px",
            border: "1.5px solid #444",
            backgroundColor: "#fafafa",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            padding: "20px",
            position: "relative",
          }}
        >
          {extras.organisationChart ? (
            <div style={{ width: "100%", height: "100%", textAlign: "left", whiteSpace: "pre-wrap", fontSize: "13px" }}>
              {extras.organisationChart}
            </div>
          ) : (
            <div style={{ textAlign: "center", color: "#888", fontSize: "13px" }}>
              <div style={{ width: "200px", height: "45px", border: "1px dashed #777", margin: "0 auto 15px", display: "grid", placeItems: "center" }}>
                Managing Director / CEO
              </div>
              <div style={{ width: "2px", height: "20px", backgroundColor: "#777", margin: "0 auto" }} />
              <div style={{ width: "320px", height: "2px", backgroundColor: "#777", margin: "0 auto" }} />
              <div style={{ display: "flex", justifyContent: "space-between", width: "360px", margin: "0 auto" }}>
                <div style={{ width: "100px", height: "40px", border: "1px dashed #777", marginTop: "15px", display: "grid", placeItems: "center", fontSize: "11px" }}>
                  Engineering
                </div>
                <div style={{ width: "100px", height: "40px", border: "1px dashed #777", marginTop: "15px", display: "grid", placeItems: "center", fontSize: "11px" }}>
                  Operations
                </div>
                <div style={{ width: "100px", height: "40px", border: "1px dashed #777", marginTop: "15px", display: "grid", placeItems: "center", fontSize: "11px" }}>
                  Quality Control
                </div>
              </div>
              <p style={{ marginTop: "30px", fontSize: "12px", color: "#999" }}>
                [ Space reserved for Organization Chart drawing or upload ]
              </p>
            </div>
          )}
        </div>

        <div style={{ textAlign: "center", marginTop: "auto", paddingTop: "50px", fontSize: "14px" }}>4</div>
      </article>

      {/* =========================================================================
          PAGE 7: ATTENDANCE REGISTER (Numbered 5 in scanned book)
         ========================================================================= */}
      <article className="logbook-page">
        <h2 style={{ fontSize: "21px", fontWeight: 900, letterSpacing: "0.06em", margin: "0 0 6px" }}>
          ATTENDANCE REGISTER
        </h2>
        <p style={{ fontSize: "14px", fontWeight: 600, margin: "0 0 4px", textAlign: "center" }}>
          (To be completed by Industry-based Supervisor)
        </p>
        <p style={{ fontSize: "13px", margin: "0 0 16px", textAlign: "center", fontStyle: "italic" }}>
          No. of days present/over number of days in week- e.g 3/5
        </p>

        <p style={{ fontSize: "14px", fontWeight: 800, margin: "10px 0 6px", textAlign: "center" }}>
          Number of Days
        </p>

        {/* Faithful 30-week two-column grid */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", margin: "10px 0 20px" }}>
          {/* Column 1: Weeks 1 to 15 */}
          <table style={{ margin: 0 }}>
            <thead>
              <tr>
                <th style={{ width: "50%", background: "#f5f5f5" }}>Week</th>
                <th style={{ width: "50%", background: "#f5f5f5" }}>Days</th>
              </tr>
            </thead>
            <tbody>
              {attendanceWeeks.slice(0, 15).map((w) => (
                <tr key={w.num}>
                  <td style={{ padding: "4px 8px", fontWeight: 600 }}>{w.label}</td>
                  <td style={{ padding: "4px 8px", textAlign: "center" }}>
                    {w.data ? `${w.confirmed} / ${w.scheduled || "—"}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Column 2: Weeks 16 to 30 */}
          <table style={{ margin: 0 }}>
            <thead>
              <tr>
                <th style={{ width: "50%", background: "#f5f5f5" }}>Week</th>
                <th style={{ width: "50%", background: "#f5f5f5" }}>Days</th>
              </tr>
            </thead>
            <tbody>
              {attendanceWeeks.slice(15, 30).map((w) => (
                <tr key={w.num}>
                  <td style={{ padding: "4px 8px", fontWeight: 600 }}>{w.label}</td>
                  <td style={{ padding: "4px 8px", textAlign: "center" }}>
                    {w.data ? `${w.confirmed} / ${w.scheduled || "—"}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ marginTop: "16px" }}>
          <h3 style={{ fontSize: "14px", fontWeight: 800, textAlign: "left", margin: "12px 0 4px" }}>
            OVERALL COMMENT
          </h3>
          <p style={{ fontSize: "12px", margin: "0 0 4px" }}>By Industry-based Supervisor:</p>
          <div
            className="logbook-fill"
            style={{
              minHeight: "55px",
              fontSize: "12px",
              lineHeight: 1.6,
              borderBottom: "1px dotted #555",
            }}
          >
            {extras.overallComment || "\u00a0"}
          </div>
        </div>

        <div style={{ marginTop: "20px" }}>
          <LogbookLine label="Name of industry-based Supervisor" value={supervisorName} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 140px", gap: "16px", alignItems: "end", marginTop: "10px" }}>
            <div className="logbook-line" style={{ margin: 0 }}>
              <span>Signature of the Supervisor</span>
              <LogbookSignature src={extras.supervisorSignature} />
            </div>
            <div
              style={{
                height: "65px",
                border: "1px dashed #777",
                display: "grid",
                placeItems: "center",
                fontSize: "11px",
                color: "#777",
              }}
            >
              Stamp of Supervisor
            </div>
          </div>
        </div>

        <div style={{ textAlign: "center", marginTop: "auto", paddingTop: "30px", fontSize: "14px" }}>5</div>
      </article>

      {/* =========================================================================
          PAGE 8: INDUSTRIAL TRAINING ASSESSMENT SHEET (Numbered 6 in scanned book)
         ========================================================================= */}
      <article className="logbook-page logbook-assessment">
        <h2 style={{ fontSize: "18px", fontWeight: 900, margin: "0 0 4px" }}>CARITAS UNIVERSITY</h2>
        <h3 style={{ fontSize: "16px", fontWeight: 800, margin: "0 0 2px" }}>
          INDUSTRIAL TRAINING ASSESSMENT SHEET
        </h3>
        <p style={{ fontSize: "14px", fontWeight: 800, margin: "0 0 16px", textAlign: "center" }}>
          END OF PROGRAMME EVALUATION
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "10px" }}>
          <LogbookLine label="Period from" value={formatLogbookDate(state.placement.periodStart ?? weeks[0]?.start)} />
          <LogbookLine label="To" value={formatLogbookDate(state.placement.periodEnd ?? weeks.at(-1)?.saturday)} />
          <LogbookLine label="Year" value={new Date().getFullYear().toString()} />
        </div>

        <LogbookLine label="Department (In Institution)" value={state.student.course || "—"} />
        <LogbookLine label="Name of Company" value={establishmentName} />
        <LogbookLine label="Type of Business" value={workplace?.sector || "—"} />

        <h3 style={{ fontSize: "15px", fontWeight: 900, textAlign: "center", margin: "16px 0 6px" }}>
          PERFORMANCE RATING
        </h3>

        <table style={{ margin: "10px 0 16px", fontSize: "11px" }}>
          <thead>
            <tr>
              <th style={{ width: "46%" }}>Criterion</th>
              <th style={{ width: "13%", textAlign: "center" }}>
                Distinction
                <br />
                <small>7.5–10</small>
              </th>
              <th style={{ width: "13%", textAlign: "center" }}>
                Credit
                <br />
                <small>6.5–7.4</small>
              </th>
              <th style={{ width: "13%", textAlign: "center" }}>
                Pass
                <br />
                <small>4.0–6.4</small>
              </th>
              <th style={{ width: "13%", textAlign: "center" }}>
                Poor
                <br />
                <small>Below 4.0</small>
              </th>
            </tr>
          </thead>
          <tbody>
            {ratingRows.map((r) => {
              const val = extras.ratings[r.key];
              const band = calculateRatingBand(val, r.max);
              return (
                <tr key={r.key}>
                  <td style={{ padding: "4px 6px" }}>
                    {r.label} <small style={{ color: "#666" }}>(Max {r.max})</small>
                  </td>
                  <td style={{ textAlign: "center", fontWeight: band === "Distinction" ? 700 : 400 }}>
                    {band === "Distinction" ? val : ""}
                  </td>
                  <td style={{ textAlign: "center", fontWeight: band === "Credit" ? 700 : 400 }}>
                    {band === "Credit" ? val : ""}
                  </td>
                  <td style={{ textAlign: "center", fontWeight: band === "Pass" ? 700 : 400 }}>
                    {band === "Pass" ? val : ""}
                  </td>
                  <td style={{ textAlign: "center", fontWeight: band === "Poor" ? 700 : 400 }}>
                    {band === "Poor" ? val : ""}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", margin: "16px 0" }}>
          <strong style={{ fontSize: "14px" }}>Total Score:</strong>
          <span style={{ fontSize: "15px", fontWeight: 800, borderBottom: "1px dotted #222", minWidth: "120px", textAlign: "center" }}>
            {completeRatings ? `${totalScore.toFixed(1)} / 100%` : "\u00a0"}
          </span>
        </div>

        <div className="logbook-line" style={{ marginTop: "18px" }}>
          <span>Signature of Industrial-based Supervisor</span>
          <LogbookSignature src={extras.supervisorSignature} />
        </div>

        <div style={{ textAlign: "center", marginTop: "auto", paddingTop: "30px", fontSize: "14px" }}>6</div>
      </article>

      {/* =========================================================================
          PAGES 9-10 (REPEATING PER WEEK): WEEKLY PROGRESS CHART & SKETCHING
         ========================================================================= */}
      {(weeks.length > 0 ? weeks : [undefined]).map((week, index) => {
        const weekIndex = index + 1;
        const weekSaturday = week ? formatLogbookDate(week.saturday) : "—";
        const weekCenter = week ? centerForDate(week.start) : establishmentName;
        const weekEvidence = week ? evidence.filter((item) => mondayOf(item.date ?? "") === week.start) : [];
        const reviews = week && week.reviews.length > 0 ? week.reviews : [undefined];

        return (
          <div className="logbook-week" key={week ? week.start : "blank-sample-week"}>
            {/* Page 9: Weekly Progress Chart */}
            <article className="logbook-page">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "16px" }}>
                <h2 style={{ fontSize: "18px", fontWeight: 900, margin: 0 }}>WEEKLY PROGRESS CHART</h2>
                <span style={{ fontSize: "14px", fontWeight: 700 }}>(WEEK ENDING: {weekSaturday})</span>
              </div>

              {weekCenter && (
                <p style={{ fontSize: "12px", color: "#444", margin: "0 0 12px" }}>
                  Establishment: <strong>{weekCenter}</strong> · Week {weekIndex}
                </p>
              )}

              <table className="logbook-progress">
                <thead>
                  <tr>
                    <th style={{ width: "70px" }}>DAY</th>
                    <th style={{ width: "110px" }}>Date</th>
                    <th>Description of Work Done</th>
                  </tr>
                </thead>
                <tbody>
                  {week ? (
                    week.days.map((d) => (
                      <tr key={d.date}>
                        <td style={{ fontWeight: 700 }}>{d.label}</td>
                        <td style={{ fontSize: "11px" }}>{formatLogbookDate(d.date)}</td>
                        <td style={{ whiteSpace: "pre-wrap", fontSize: "12px", lineHeight: 1.45 }}>
                          {d.entry?.summary ?? ""}
                        </td>
                      </tr>
                    ))
                  ) : (
                    ["Mon", "Tue", "Wed", "Thurs.", "Fri", "Sat"].map((dayName) => (
                      <tr key={dayName}>
                        <td style={{ fontWeight: 700 }}>{dayName}</td>
                        <td />
                        <td />
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </article>

            {/* Page 10: For Sketching, Diagrams and Graphs */}
            <article className={`logbook-page${week && week.reviews.length > 1 ? " has-multiple-reviews" : ""}`}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "10px" }}>
                <h2 style={{ fontSize: "17px", fontWeight: 900, margin: 0 }}>
                  FOR SKETCHING, DIAGRAMS AND GRAPHS
                </h2>
                <span style={{ fontSize: "13px" }}>Date: {weekSaturday}</span>
              </div>

              <p style={{ fontStyle: "italic", fontSize: "12px", margin: "0 0 4px" }}>
                (Additional drawing may be attached where necessary)
              </p>
              <p style={{ fontStyle: "italic", fontSize: "12px", margin: "0 0 16px" }}>
                The student may also use this space for additional reports.
              </p>

              {/* Uploaded Evidence Area */}
              <div
                className="logbook-images"
                style={{
                  minHeight: "280px",
                  border: "1px dashed #cbd5e1",
                  padding: "10px",
                  borderRadius: "4px",
                  marginBottom: "16px",
                  backgroundColor: "#fafafa",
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
                      <figcaption style={{ fontSize: "11px", color: "#555", marginTop: "4px" }}>
                        {item.name}
                      </figcaption>
                    </figure>
                  ))
                ) : (
                  <div style={{ gridColumn: "1 / -1", display: "grid", placeItems: "center", color: "#94a3b8", fontSize: "12px" }}>
                    [ Space for Student Drawings, Technical Sketches, Flowcharts, or Circuit Diagrams ]
                  </div>
                )}
              </div>

              {/* Student Signature Line */}
              <div className="logbook-line" style={{ margin: "16px 0 20px" }}>
                <span>Student&apos;s signature</span>
                <LogbookSignature src={extras.studentSignature} />
                <span style={{ marginLeft: "auto" }}>Date {weekSaturday}</span>
              </div>

              {/* Supervisor Comments and Signature */}
              {reviews.map((rev, revIdx) => (
                <div className="logbook-weekly-review" key={rev?.assignmentId ?? revIdx} style={{ marginTop: "16px" }}>
                  <h3 style={{ fontSize: "13px", fontWeight: 800, textAlign: "left", margin: "0 0 6px" }}>
                    Comments by industry-based supervisor
                  </h3>
                  {rev?.assignmentId && (
                    <LogbookLine
                      label="Training establishment"
                      value={[state.placement, state.scheduledPlacement, ...(state.centerHistory ?? [])].find((item) => item?.id === rev.assignmentId)?.snapshot?.businessName}
                    />
                  )}
                  <p className="logbook-fill">{rev?.feedback || "\u00a0"}</p>
                  <LogbookLine label="Supervisor name" value={rev?.supervisorName} />
                  <div className="logbook-line" style={{ marginTop: "12px" }}>
                    <span>Supervisor signature</span>
                    <LogbookSignature src={rev?.signature} />
                    <span>Date {formatLogbookDate(rev?.reviewedAt)}</span>
                  </div>
                </div>
              ))}
            </article>
          </div>
        );
      })}

      {/* =========================================================================
          PAGE 11: EXTRA SKETCHING / OVERFLOW DIAGRAMS PAGE (Numbered 8 in scanned book)
         ========================================================================= */}
      <article className="logbook-page">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "10px" }}>
          <h2 style={{ fontSize: "17px", fontWeight: 900, margin: 0 }}>
            FOR SKETCHING, DIAGRAMS AND GRAPHS
          </h2>
          <span style={{ fontSize: "13px" }}>Date: ........................</span>
        </div>

        <p style={{ fontStyle: "italic", fontSize: "12px", margin: "0 0 4px" }}>
          (Additional drawing may be attached where necessary)
        </p>
        <p style={{ fontStyle: "italic", fontSize: "12px", margin: "0 0 20px" }}>
          The student may also use this space for additional reports.
        </p>

        <div
          style={{
            height: "450px",
            border: "1px dashed #cbd5e1",
            backgroundColor: "#fafafa",
            display: "grid",
            placeItems: "center",
            color: "#94a3b8",
            fontSize: "13px",
            marginBottom: "20px",
          }}
        >
          [ Overflow space for additional engineering schematics, project designs, or technical notes ]
        </div>

        <div className="logbook-line" style={{ margin: "16px 0 20px" }}>
          <span>Student&apos;s signature</span>
          <span style={{ flex: 1, borderBottom: "1px dotted #647174", height: "24px" }} />
          <span style={{ marginLeft: "20px" }}>Date: ........................</span>
        </div>

        <div style={{ marginTop: "16px" }}>
          <h3 style={{ fontSize: "13px", fontWeight: 800, textAlign: "left", margin: "0 0 6px" }}>
            Comments by industry-based supervisor
          </h3>
          <div style={{ borderBottom: "1px dotted #555", height: "30px" }} />
          <div style={{ borderBottom: "1px dotted #555", height: "30px" }} />
          <div className="logbook-line" style={{ marginTop: "12px" }}>
            <span>Name &amp; Signature</span>
            <span style={{ flex: 1, borderBottom: "1px dotted #647174", height: "24px" }} />
            <span style={{ marginLeft: "20px" }}>Date: ........................</span>
          </div>
        </div>

        <div style={{ textAlign: "center", marginTop: "auto", paddingTop: "30px", fontSize: "14px" }}>8</div>
      </article>

      {/* =========================================================================
          PAGE 12: FOR THE USE OF THE INSTITUTION SUPERVISOR ONLY (3 visits, 1 page each)
         ========================================================================= */}
      {visitLabels.map((label, index) => (
        <article className="logbook-page logbook-visit" data-institution-visit={label.toLowerCase()} key={label}>
          <h2>FOR THE USE OF THE INSTITUTION SUPERVISOR ONLY</h2>
          <h3>General comments on {label.toLowerCase()} visit</h3>
          <p className="logbook-fill logbook-comment">{extras.visits[index]?.comment || "\u00a0"}</p>
          <LogbookLine label="Name of supervisor" value={extras.visits[index]?.name} />
          <div className="logbook-line">
            <span>Signature of supervisor</span>
            <LogbookSignature src={extras.visits[index]?.signature} />
          </div>
          <LogbookLine label="Date" value={formatLogbookDate(extras.visits[index]?.date)} />
        </article>
      ))}

      {/* =========================================================================
          PAGE 13: COMMENTS BY ITF OFFICIALS (Numbered 10 in scanned book)
         ========================================================================= */}
      <article className="logbook-page logbook-itf logbook-page-final">
        <h2>COMMENTS BY ITF OFFICIALS</h2>
        <div className="logbook-itf-space" />
        <LogbookLine label="Name of official" />
        <div className="logbook-line">
          <span>Signature of official</span>
          <span className="logbook-signature-blank" />
        </div>
        <LogbookLine label="Date" />
      </article>

      {/* =========================================================================
          PAGES 14-16: OFFICIAL ITF AREA OFFICES DIRECTORY (Offices 1 to 26)
         ========================================================================= */}
      {/* Page 14 (Offices 1 to 10) - Numbered 11 in scanned book */}
      <article className="logbook-page">
        <h2 style={{ fontSize: "18px", fontWeight: 900, letterSpacing: "0.05em", marginBottom: "24px" }}>
          LIST OF ITF OFFICES
        </h2>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px 24px", fontSize: "12px", lineHeight: 1.45 }}>
          {itfOffices.slice(0, 10).map((office) => (
            <div key={office.id} style={{ display: "flex", gap: "8px" }}>
              <span style={{ fontWeight: 800, minWidth: "24px" }}>({office.id})</span>
              <div>
                <strong style={{ display: "block", color: "#111" }}>{office.name}</strong>
                <span style={{ color: "#333", fontSize: "11px" }}>{office.details}</span>
              </div>
            </div>
          ))}
        </div>

        <div style={{ textAlign: "center", marginTop: "auto", paddingTop: "40px", fontSize: "14px" }}>11</div>
      </article>

      {/* Page 15 (Offices 11 to 20) - Numbered 12 in scanned book */}
      <article className="logbook-page">
        <h2 style={{ fontSize: "18px", fontWeight: 900, letterSpacing: "0.05em", marginBottom: "24px" }}>
          LIST OF ITF OFFICES (Contd.)
        </h2>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px 24px", fontSize: "12px", lineHeight: 1.45 }}>
          {itfOffices.slice(10, 20).map((office) => (
            <div key={office.id} style={{ display: "flex", gap: "8px" }}>
              <span style={{ fontWeight: 800, minWidth: "24px" }}>({office.id})</span>
              <div>
                <strong style={{ display: "block", color: "#111" }}>{office.name}</strong>
                <span style={{ color: "#333", fontSize: "11px" }}>{office.details}</span>
              </div>
            </div>
          ))}
        </div>

        <div style={{ textAlign: "center", marginTop: "auto", paddingTop: "40px", fontSize: "14px" }}>12</div>
      </article>

      {/* Page 16 (Offices 21 to 26) - Numbered 13 in scanned book */}
      <article className="logbook-page">
        <h2 style={{ fontSize: "18px", fontWeight: 900, letterSpacing: "0.05em", marginBottom: "24px" }}>
          LIST OF ITF OFFICES (Contd.)
        </h2>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px 24px", fontSize: "12px", lineHeight: 1.45 }}>
          {itfOffices.slice(20, 26).map((office) => (
            <div key={office.id} style={{ display: "flex", gap: "8px" }}>
              <span style={{ fontWeight: 800, minWidth: "24px" }}>({office.id})</span>
              <div>
                <strong style={{ display: "block", color: "#111" }}>{office.name}</strong>
                <span style={{ color: "#333", fontSize: "11px" }}>{office.details}</span>
              </div>
            </div>
          ))}
        </div>

        <div style={{ marginTop: "40px", padding: "16px", border: "1px solid #b5c9c9", borderRadius: "8px", backgroundColor: "#f8fafc" }}>
          <p style={{ margin: 0, fontSize: "12px", color: "#475569", textAlign: "center" }}>
            For current national SIWES guidelines and updated area office contact information, visit the{" "}
            <a href="https://siwes.itf.gov.ng" target="_blank" rel="noreferrer" style={{ color: "#0f766e", textDecoration: "underline" }}>
              Official ITF-SIWES portal
            </a>
            .
          </p>
        </div>

        <div style={{ textAlign: "center", marginTop: "auto", paddingTop: "40px", fontSize: "14px" }}>13</div>
      </article>
    </section>
  );
}
