/**
 * School reports: how each cohort is doing, which students need a nudge and
 * why, and a CSV the SIWES office can open in Excel. Pure functions, so the
 * school page and the CSV download count the same way.
 */
import type { PilotWeek } from "./pilot";
import { STUDENT_STATUS_LABEL, type WeekSummary, type studentStatus } from "./roster";

type Status = ReturnType<typeof studentStatus>;

export type ReportPlacement = {
  start_date: string;
  end_date: string;
  workplace_name: string;
  supervisor_name: string | null;
  supervisor_email: string | null;
  /** Name of the business SIWIT verified that lists this supervisor, if any. */
  employer_name?: string | null;
  weeks: PilotWeek[];
  summary: WeekSummary;
};

export type ReportStudent = {
  id: string;
  email: string;
  full_name: string | null;
  student_number: string | null;
  department: string | null;
  session: string | null;
  claim_status: string;
  active: boolean;
  status: Status;
  placements: ReportPlacement[];
};

export type Cohort = {
  session: string;
  department: string;
  students: number;
  signedIn: number;
  withSupervisor: number;
  weeksDue: number;
  weeksSigned: number;
  /** Signed weeks as a share of weeks that have ended, 0 to 100; null before any week has ended. */
  completion: number | null;
  atRisk: number;
};

export type Concern = { student: ReportStudent; reasons: string[]; weight: number };

/** A supervisor gets this many days after a week ends before we call it late. */
export const SIGN_GRACE_DAYS = 7;

function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/** Weeks that ended before today; the ones a student should already have filled. */
export function weeksDue(placement: ReportPlacement, today: string) {
  return placement.weeks.filter((week) => week.end < today).length;
}

/** Why a student needs the SIWES office's attention, most serious first. Empty when on track. */
export function concernsFor(student: ReportStudent, today: string): Concern | null {
  if (student.status === "inactive") return null;
  const reasons: string[] = [];
  let weight = 0;
  if (student.claim_status !== "claimed") {
    reasons.push("Hasn't signed in to SIWIT");
    weight += 1;
  } else if (student.placements.length === 0) {
    reasons.push("No workplace supervisor connected");
    weight += 2;
  }
  const lateBy = addDays(today, -SIGN_GRACE_DAYS);
  for (const placement of student.placements) {
    const { missing, returned } = placement.summary;
    const lateSign = placement.weeks.filter((week) => week.state === "waiting" && week.end < lateBy).length;
    if (missing > 0) { reasons.push(`${plural(missing, "week")} with no entries`); weight += 3 * missing; }
    if (returned > 0) { reasons.push(`${plural(returned, "week")} returned for changes`); weight += 2 * returned; }
    if (lateSign > 0) { reasons.push(`${plural(lateSign, "week")} waiting over ${SIGN_GRACE_DAYS} days for the supervisor`); weight += lateSign; }
    if (placement.end_date < today) {
      const unsigned = placement.weeks.length - placement.summary.signed;
      if (unsigned > 0) { reasons.push(`Placement ended with ${plural(unsigned, "week")} unsigned`); weight += 2; }
    }
  }
  return reasons.length ? { student, reasons, weight } : null;
}

/** Students who need a nudge, most serious first, then by name. */
export function atRisk(students: ReportStudent[], today: string): Concern[] {
  return students
    .map((student) => concernsFor(student, today))
    .filter((concern): concern is Concern => concern !== null)
    .sort((a, b) => b.weight - a.weight || (a.student.full_name ?? a.student.email).localeCompare(b.student.full_name ?? b.student.email));
}

/** One row per session and department, for the students still on the roster. */
export function cohorts(students: ReportStudent[], today: string): Cohort[] {
  const groups = new Map<string, Cohort>();
  for (const student of students) {
    if (student.status === "inactive") continue;
    const session = student.session?.trim() || "No session given";
    const department = student.department?.trim() || "No department given";
    const key = `${session}\u0000${department}`;
    const cohort = groups.get(key) ?? {
      session, department, students: 0, signedIn: 0, withSupervisor: 0, weeksDue: 0, weeksSigned: 0, completion: null, atRisk: 0,
    };
    cohort.students += 1;
    if (student.claim_status === "claimed") cohort.signedIn += 1;
    if (student.placements.length > 0) cohort.withSupervisor += 1;
    for (const placement of student.placements) {
      cohort.weeksDue += weeksDue(placement, today);
      cohort.weeksSigned += placement.weeks.filter((week) => week.end < today && week.state === "signed").length;
    }
    if (concernsFor(student, today)) cohort.atRisk += 1;
    groups.set(key, cohort);
  }
  return [...groups.values()]
    .map((cohort) => ({ ...cohort, completion: cohort.weeksDue ? Math.round((cohort.weeksSigned / cohort.weeksDue) * 100) : null }))
    .sort((a, b) => b.session.localeCompare(a.session) || a.department.localeCompare(b.department));
}

/**
 * One CSV cell. Quotes when needed, and puts an apostrophe before anything a
 * spreadsheet would run as a formula, since names and workplaces are typed by students.
 */
export function csvCell(value: string | number | null | undefined): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const CSV_HEADER = [
  "Full name", "Email", "Matric number", "Department", "Session", "Status", "Workplace", "Supervisor", "Verified employer",
  "Weeks due", "Weeks signed", "Weeks with no entries", "Weeks returned", "Weeks waiting", "Concerns",
];

/** The whole roster as a CSV, one row per student (and per placement, if a student has more than one). */
export function reportCsv(students: ReportStudent[], today: string): string {
  const rows = [CSV_HEADER];
  for (const student of students) {
    const concern = concernsFor(student, today);
    const base = [
      student.full_name ?? "", student.email, student.student_number ?? "", student.department ?? "", student.session ?? "",
      STUDENT_STATUS_LABEL[student.status],
    ];
    const placements: (ReportPlacement | null)[] = student.placements.length ? student.placements : [null];
    for (const placement of placements) {
      rows.push([
        ...base,
        placement?.workplace_name ?? "",
        placement ? placement.supervisor_name ?? placement.supervisor_email ?? "" : "",
        placement?.employer_name ?? "",
        placement ? String(weeksDue(placement, today)) : "",
        placement ? String(placement.summary.signed) : "",
        placement ? String(placement.summary.missing) : "",
        placement ? String(placement.summary.returned) : "",
        placement ? String(placement.summary.waiting) : "",
        concern?.reasons.join("; ") ?? "",
      ]);
    }
  }
  // A byte-order mark so Excel reads names with accents correctly.
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
