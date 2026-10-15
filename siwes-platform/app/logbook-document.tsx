"use client";

import { useEffect, useMemo, useState } from "react";
import type { DemoState, DemoWorkplace } from "../lib/demo";
import { mondayOf, scheduledDayCount, workedWeeks, type WorkedWeek } from "../lib/logbook";
import SignaturePad from "./signature-pad";

type Image = { name: string; dataUrl: string; date?: string };
type Visit = { name: string; date: string; comment: string; signature: string };
type Extras = {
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
  visits: Visit[];
};
const blankVisit = (): Visit => ({ name: "", date: "", comment: "", signature: "" });
const empty: Extras = { studentSignature: "", supervisorName: "", supervisorSignature: "", scheduledDays: {}, organisationSize: "", organisationJobs: "", organisationDescription: "", organisationChart: "", overallComment: "", ratings: {}, visits: [blankVisit(), blankVisit(), blankVisit()] };
const storageKey = "siwit-typed-logbook-v1";
const visitLabels = ["First", "Second", "Third"] as const;
const ratingRows = [
  ["attendance", "Attendance", 10], ["punctuality", "Punctuality", 10], ["output", "Work output", 10],
  ["quality", "Quality of work (thoroughness, neatness and accuracy)", 10], ["general", "Knowledge of job: general", 5],
  ["technical", "Knowledge of job: technical", 5], ["learning", "Willingness to learn", 10],
  ["qualities", "Personal qualities (appearance, sociability, leadership and integrity)", 5], ["discipline", "Discipline", 5],
  ["cooperation", "Co-operation with associates", 10], ["dependability", "Dependability", 10],
  ["initiative", "Initiative and earnestness in seeking increased responsibilities", 10],
] as const;
function nice(date?: string) {
  if (!date) return "";
  const day = date.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  const value = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(value.getTime()) || value.toISOString().slice(0, 10) !== day) return "";
  return value.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
function Line({ label, value }: { label: string; value?: string }) {
  return <div className="logbook-line"><span>{label}</span><strong>{value || "\u00a0"}</strong></div>;
}
function Signature({ src }: { src?: string }) { return src ? <img className="logbook-signature" src={src} alt="Recorded signature" /> : <span className="logbook-signature-blank" />; }
function ratingBand(score: string | undefined, max: number) {
  if (score === undefined || score === "") return "";
  const scaled = Number(score) * 10 / max;
  return scaled >= 7.5 ? "Distinction" : scaled >= 6.5 ? "Credit" : scaled >= 4 ? "Pass" : "Poor";
}

export default function LogbookDocument({ state, workplace, evidence, studentPhoto, institutionLogo, role, readonly = false }: { state: DemoState; workplace?: DemoWorkplace; evidence: Image[]; studentPhoto?: string; institutionLogo?: string; role: "student" | "supervisor" | "institution"; readonly?: boolean }) {
  const [extras, setExtras] = useState<Extras>(empty);
  const [loaded, setLoaded] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [signatureTarget, setSignatureTarget] = useState<"student" | "supervisor" | number | null>(null);
  const recordKey = state.placement.id ? `${storageKey}-${state.student.email}-${state.placement.id}` : storageKey;
  const establishmentName = state.placement.snapshot?.businessName ?? workplace?.name;
  useEffect(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(recordKey) ?? "null") as Partial<Extras> | null;
      if (parsed && typeof parsed === "object") setExtras({ ...empty, ...parsed, visits: [0, 1, 2].map((index) => ({ ...blankVisit(), ...parsed.visits?.[index] })) });
      else if (state.placement.id) {
        const earlier = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Partial<Extras> | null;
        setExtras({ ...empty, studentSignature: earlier?.studentSignature ?? "", visits: [0, 1, 2].map((index) => ({ ...blankVisit(), ...earlier?.visits?.[index] })), supervisorName: state.placement.supervisorName ?? "" });
      } else setExtras(empty);
    } catch { setExtras(empty); }
    setLoaded(recordKey);
  }, [recordKey]);
  useEffect(() => { if (loaded === recordKey && !readonly) try { localStorage.setItem(recordKey, JSON.stringify(extras)); } catch { setUploadError("Browser storage is full. This update may be lost when the tab closes."); } }, [extras, loaded, readonly, recordKey]);
  const weeks = useMemo(() => workedWeeks(state.entries, state.checkIns, state.weeklyReviews), [state.entries, state.checkIns, state.weeklyReviews]);
  // Prefill from facts the platform already holds; the human still fills what is genuinely unknown.
  const trainingActivities = state.placement.snapshot?.trainingActivities?.join(", ") ?? "";
  const scheduledFor = (week: WorkedWeek) => {
    const typed = extras.scheduledDays[week.start];
    if (typed !== undefined && typed !== "") return typed;
    const derived = scheduledDayCount(week, state.placement.scheduledDays, state.placement.periodStart, state.placement.periodEnd);
    return derived > 0 ? String(derived) : "";
  };
  const centerForDate = (date: string) => {
    const prior = state.centerHistory?.find((item) => (!item.selectedAt || item.selectedAt <= date) && date <= item.endedAt);
    return prior ? state.workplaces.find((item) => item.id === prior.workplaceId)?.name ?? "Previous establishment" : workplace?.name ?? "";
  };
  const total = ratingRows.reduce((sum, [key]) => sum + (extras.ratings[key] === "" || extras.ratings[key] === undefined ? 0 : Number(extras.ratings[key])), 0);
  const completeRatings = ratingRows.every(([key]) => extras.ratings[key] !== undefined && extras.ratings[key] !== "");
  const set = <K extends keyof Extras>(key: K, value: Extras[K]) => setExtras((current) => ({ ...current, [key]: value }));
  const setVisit = (index: number, key: keyof Visit, value: string) => setExtras((current) => ({ ...current, visits: current.visits.map((visit, visitIndex) => visitIndex === index ? { ...visit, [key]: value } : visit) }));
  function saveSignature(image: string) {
    if (signatureTarget === "student") set("studentSignature", image);
    else if (signatureTarget === "supervisor") set("supervisorSignature", image);
    else if (signatureTarget !== null) setVisit(signatureTarget, "signature", image);
    setSignatureTarget(null);
  }
  if (role === "supervisor" && !readonly) return <section className="supervisor-questions" aria-label="Workplace supervisor student assessment">
    {signatureTarget !== null && <SignaturePad label="Workplace supervisor signature" onSave={saveSignature} onClose={() => setSignatureTarget(null)} />}
    <div className="logbook-controls"><div><span className="eyebrow">WORKPLACE SUPERVISOR</span><h2>Student assessment</h2><p>Record your attendance assessment and end-of-programme scores. These details appear in the student's completed logbook.</p></div></div>
    <div className="logbook-edit supervisor-answer-form">
      <fieldset><legend>Supervisor details and attendance</legend>
        <label>Supervisor name<input value={state.placement.supervisorName ?? extras.supervisorName} readOnly={!!state.placement.supervisorName} onChange={(event) => set("supervisorName", event.target.value)} maxLength={100} /></label>
        <div className="signature-field"><strong>Add your signature</strong><button type="button" className="button outline" onClick={() => setSignatureTarget("supervisor")}>{extras.supervisorSignature ? "Sign again" : "Sign on screen"}</button></div>
        <label>How would you describe the student's overall attendance?<textarea value={extras.overallComment} onChange={(event) => set("overallComment", event.target.value)} maxLength={600} /></label>
        {weeks.map((week) => <label key={week.start}>How many work days were scheduled for the week ending {nice(week.saturday)}?<input type="number" min="1" max="7" value={scheduledFor(week)} onChange={(event) => { const value = event.target.value; if (value === "" || /^[1-7]$/.test(value)) set("scheduledDays", { ...extras.scheduledDays, [week.start]: value }); }} /></label>)}
        {!weeks.length && <p className="hint">Scheduled-day questions appear when the student records a training week.</p>}
      </fieldset>
      <fieldset><legend>End-of-programme assessment</legend><p>Enter your own scores. Nothing is graded automatically.</p>
        {ratingRows.map(([key, label, max]) => <label key={key}>{label} (0–{max})<input type="number" min="0" max={max} step="0.1" value={extras.ratings[key] ?? ""} onChange={(event) => { const value = event.target.value; if (value === "" || Number(value) >= 0 && Number(value) <= max) set("ratings", { ...extras.ratings, [key]: value }); }} /></label>)}
      </fieldset>
      {uploadError && <p role="status">{uploadError}</p>}
    </div>
    <p className="hint">Answers save in this browser for the demo. Weekly remarks, signatures and review dates are recorded in Students &amp; attendance and appear in the student's printed logbook.</p>
  </section>;
  return <section className="logbook-document" aria-label="Typed printable Caritas logbook">
    {!readonly && signatureTarget !== null && <SignaturePad label={signatureTarget === "student" ? "Student signature" : signatureTarget === "supervisor" ? "Workplace supervisor signature" : `Institution supervisor visit ${signatureTarget + 1}`} onSave={saveSignature} onClose={() => setSignatureTarget(null)} />}
    {!readonly && <div className="logbook-controls no-print">
      <div><span className="eyebrow">SCHOOL FORM PREVIEW</span><h2>Typed logbook</h2><p>The pages below follow the blank Caritas form. Only recorded work weeks appear. Missing details stay blank for the right person to complete.</p></div>
      <button className="button dark" onClick={() => window.print()}>Print or save as PDF</button>
    </div>}
    {!readonly && <div className="logbook-edit no-print">
      {role === "student" && <div className="signature-field"><strong>Student signature</strong><button type="button" className="button outline" onClick={() => setSignatureTarget("student")}>{extras.studentSignature ? "Sign again" : "Sign on screen"}</button><small>Used on each worked week.</small></div>}
      {role === "institution" && <><label>Organisation size<select value={state.placement.snapshot?.organizationSize ?? extras.organisationSize} onChange={(event) => set("organisationSize", event.target.value)}><option value="">Not supplied</option><option>Large</option><option>Medium</option><option>Small</option></select></label><label>Jobs undertaken / number of employees<textarea value={extras.organisationJobs} onChange={(event) => set("organisationJobs", event.target.value)} maxLength={1000} /></label><label>Organisation description<textarea value={extras.organisationDescription} onChange={(event) => set("organisationDescription", event.target.value)} maxLength={1000} /></label><label>Organisation chart description<textarea value={extras.organisationChart} onChange={(event) => set("organisationChart", event.target.value)} maxLength={1000} /></label>{extras.visits.map((visit, index) => <fieldset key={index}><legend>{["First", "Second", "Third"][index]} institution supervisor visit</legend><label>Staff name<input value={visit.name} onChange={(event) => setVisit(index, "name", event.target.value)} maxLength={100} /></label><label>Visit date<input type="date" value={visit.date} onChange={(event) => setVisit(index, "date", event.target.value)} /></label><label>General comments<textarea value={visit.comment} onChange={(event) => setVisit(index, "comment", event.target.value)} maxLength={1000} /></label><div className="signature-field"><strong>Visit signature</strong><button type="button" className="button outline" onClick={() => setSignatureTarget(index)}>{visit.signature ? "Sign again" : "Sign on screen"}</button></div></fieldset>)}</>}
      {uploadError && <p role="status">{uploadError}</p>}
    </div>}
    <article className="logbook-page logbook-cover"><div className="logbook-school-mark">{institutionLogo ? <img src={institutionLogo} alt="Caritas University logo" /> : <span role="img" aria-label="Caritas University logo from the school logbook" />}</div><p>CARITAS UNIVERSITY AMORJI NIKE<br /><small>PMB 01784, ENUGU · ENUGU STATE</small></p><h2>STUDENTS INDUSTRIAL WORK EXPERIENCE SCHEME<br />(SIWES)</h2><h1>STUDENT&apos;S TRAINING LOG BOOK</h1><Line label="Student" value={state.student.name} /><Line label="Registration number" value={state.student.matricNumber} /><Line label="Course of study" value={state.student.course} /><Line label="Training establishment" value={establishmentName} /></article>
    <article className="logbook-page"><h2>THE LOG BOOK</h2><p>This book is to assist the student to keep record of the training. It will show the departments and sections in which the student has worked and the period of time spent in each.</p><p>The daily work carried out during the periods of training is to be recorded clearly with sketches and diagrams where applicable.</p><p>Students are required to present the logbook at intervals to the industry-based supervisor for assessment of content and progress. The supervisor can use any page for comments where necessary.</p><p>The training supervisor of Caritas University will check the logbook at regular intervals to ensure that proper training is being received and record comments towards the end of the book.</p><p>The ITF may use the final page for its official purposes.</p><h3>CHANGE OF ATTACHMENT</h3><p>A student is expected to start and finish industrial training in one establishment. If a change is necessary, the printed school form asks the student to secure written permission from the Careers Department and state the name and street address of the new company or industry.</p>{state.centerHistory?.map((center, index) => <Line key={index} label={`Previous establishment ${index + 1}`} value={state.workplaces.find((item) => item.id === center.workplaceId)?.name} />)}<h3>Request to the industry-based supervisor</h3><p>Please complete the attendance register and end-of-programme evaluation sheet.</p></article>
    <article className="logbook-page"><div className="logbook-passport">{studentPhoto ? <img src={studentPhoto} alt="Student passport photograph" /> : "STUDENT PASSPORT PHOTOGRAPH"}</div><h2>STUDENT&apos;S PARTICULARS</h2><Line label="Name of student" value={state.student.name} /><Line label="Registration number" value={state.student.matricNumber} /><Line label="Institution" value={state.student.institution} /><Line label="Course of study" value={state.student.course} /><Line label="Year of course" /><Line label="Company / establishment" value={establishmentName} /><Line label="Industry-based supervisor" value={state.placement.supervisorName ?? extras.supervisorName} /></article>
    <article className="logbook-page"><h2>ORGANIZATION PROFILE</h2><Line label="Name of establishment" value={establishmentName} /><Line label="Location and address" value={state.placement.location?.address ?? workplace?.address} /><Line label="Size of organization" value={state.placement.snapshot?.organizationSize ?? extras.organisationSize} /><h3>PRODUCTIONS / JOBS UNDERTAKEN / NUMBER OF EMPLOYEES</h3><p className="logbook-fill">{extras.organisationJobs || trainingActivities || "\u00a0"}</p><h3>Description of organization</h3><p className="logbook-fill">{extras.organisationDescription || workplace?.description || "\u00a0"}</p><h3>Organization chart</h3><p className="logbook-fill">{extras.organisationChart || "\u00a0"}</p></article>
    <article className="logbook-page"><h2>ATTENDANCE REGISTER</h2><p>To be completed by the industry-based supervisor. Number of days present over number of scheduled days in the week.</p><table><thead><tr><th>Week</th><th>Ending Saturday</th><th>Training establishment</th><th>Confirmed / scheduled days</th></tr></thead><tbody>{weeks.map((week, index) => <tr key={week.start}><td>{index + 1}</td><td>{nice(week.saturday)}</td><td>{centerForDate(week.start)}</td><td>{week.confirmedDays} / {scheduledFor(week) || "—"}</td></tr>)}</tbody></table>{!weeks.length && <p>No training weeks recorded yet.</p>}<h3>Overall comment by industry-based supervisor</h3><p className="logbook-fill">{extras.overallComment || "\u00a0"}</p><Line label="Supervisor name" value={state.placement.supervisorName ?? extras.supervisorName} /><div className="logbook-line"><span>Supervisor signature</span><Signature src={extras.supervisorSignature} /></div><div className="logbook-line"><span>Stamp</span><strong>&nbsp;</strong></div></article>
    <article className="logbook-page logbook-assessment"><h2>CARITAS UNIVERSITY<br />INDUSTRIAL TRAINING ASSESSMENT SHEET<br />END OF PROGRAMME EVALUATION</h2><Line label="Period from" value={nice(state.placement.periodStart ?? weeks[0]?.start)} /><Line label="To" value={nice(state.placement.periodEnd ?? weeks.at(-1)?.saturday)} /><Line label="Department (in institution)" value={state.student.course} /><Line label="Name of company" value={establishmentName} /><Line label="Type of business" value={workplace?.sector} /><h3>PERFORMANCE RATING</h3><p>Distinction 7.5–10 · Credit 6.5–7.4 · Pass 4.0–6.4 · Poor below 4.0</p><table><thead><tr><th>Criterion</th><th>Max.</th><th>Distinction</th><th>Credit</th><th>Pass</th><th>Poor</th></tr></thead><tbody>{ratingRows.map(([key, label, max]) => <tr key={key}><td>{label}</td><td>{max}</td>{(["Distinction", "Credit", "Pass", "Poor"] as const).map((band) => <td key={band}>{ratingBand(extras.ratings[key], max) === band ? extras.ratings[key] : ""}</td>)}</tr>)}</tbody></table><Line label="Total score" value={completeRatings ? `${total.toFixed(1)} / 100` : ""} /><div className="logbook-line"><span>Industry-based supervisor signature</span><Signature src={extras.supervisorSignature} /></div></article>
    {weeks.map((week, index) => <div className="logbook-week" key={week.start}><article className="logbook-page"><h2>WEEKLY PROGRESS CHART <small>Week {index + 1} · ending {nice(week.saturday)} · {centerForDate(week.start)}</small></h2><table className="logbook-progress"><thead><tr><th>Day</th><th>Date</th><th>Description of work done</th></tr></thead><tbody>{week.days.map((day) => <tr key={day.date}><td>{day.label}</td><td>{nice(day.date)}</td><td>{day.entry?.summary ?? ""}</td></tr>)}</tbody></table></article><article className={`logbook-page${week.reviews.length > 1 ? " has-multiple-reviews" : ""}`}><h2>FOR SKETCHING, DIAGRAMS AND GRAPHS</h2><p>Week ending {nice(week.saturday)}. Images and diagrams supplied by the student for this week.</p><div className="logbook-images">{evidence.filter((item) => mondayOf(item.date ?? "") === week.start).map((item, imageIndex) => <figure key={`${item.name}-${imageIndex}`}><img src={item.dataUrl} alt={item.name} /><figcaption>{item.name}</figcaption></figure>)}</div><div className="logbook-line"><span>Student&apos;s signature</span><Signature src={extras.studentSignature} /><span>Date {nice(week.saturday)}</span></div>{(week.reviews.length ? week.reviews : [undefined]).map((review, reviewIndex) => <div className="logbook-weekly-review" key={review?.assignmentId ?? reviewIndex}><h3>Comments by industry-based supervisor</h3>{review?.assignmentId && <Line label="Training establishment" value={[state.placement, state.scheduledPlacement, ...(state.centerHistory ?? [])].find((item) => item?.id === review.assignmentId)?.snapshot?.businessName} />}<p className="logbook-fill">{review?.feedback || "\u00a0"}</p><Line label="Supervisor name" value={review?.supervisorName} /><div className="logbook-line"><span>Supervisor signature</span><Signature src={review?.signature} /><span>Date {nice(review?.reviewedAt)}</span></div></div>)}</article></div>)}
    {visitLabels.map((label, index) => <article className="logbook-page logbook-visit" data-institution-visit={label.toLowerCase()} key={label}><h2>FOR THE USE OF THE INSTITUTION SUPERVISOR ONLY</h2><h3>General comments on {label.toLowerCase()} visit</h3><p className="logbook-fill logbook-comment">{extras.visits[index]?.comment || "\u00a0"}</p><Line label="Name of supervisor" value={extras.visits[index]?.name} /><div className="logbook-line"><span>Signature of supervisor</span><Signature src={extras.visits[index]?.signature} /></div><Line label="Date" value={nice(extras.visits[index]?.date)} /></article>)}
    <article className="logbook-page logbook-itf logbook-page-final"><h2>COMMENTS BY ITF OFFICIALS</h2><div className="logbook-itf-space" /><Line label="Name of official" /><Line label="Signature of official" /><Line label="Date" /></article>
    <p className="logbook-office-link no-print">The ITF official page stays blank for an in-person visit. Find a current office on the <a href="https://siwes.itf.gov.ng/Identity/LandingPage/contact" target="_blank" rel="noreferrer">official ITF-SIWES office directory</a>.</p>
  </section>;
}
