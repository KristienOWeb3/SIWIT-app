/**
 * School roster rules shared by the school API route and the school workspace.
 *
 * A school's SIWES coordinator adds students one at a time or from a spreadsheet
 * saved as CSV. Each row becomes an unclaimed student record; the student claims it
 * the first time they sign in with the same email (see app/api/session/route.ts).
 */

import type { PilotWeek } from "./pilot";

export const MAX_IMPORT_ROWS = 2000;
export const MAX_CSV_BYTES = 1_000_000;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type RosterStudent = {
  email: string;
  fullName: string;
  matricNumber: string;
  department: string;
  session: string;
  course: string | null;
};

export type RosterRowError = { row: number; message: string };

const clean = (value: unknown, max: number) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Checks one student's details. Returns the cleaned record or a message for the coordinator. */
export function validateRosterStudent(input: Record<string, unknown>): { student: RosterStudent } | { error: string } {
  const student: RosterStudent = {
    email: clean(input.email, 254).toLowerCase(),
    fullName: clean(input.fullName, 120),
    matricNumber: clean(input.matricNumber ?? input.studentNumber, 40).toUpperCase(),
    department: clean(input.department, 120),
    session: clean(input.session, 20),
    course: clean(input.course, 120) || null,
  };
  if (!EMAIL.test(student.email)) return { error: "Enter a valid student email." };
  if (student.fullName.length < 2) return { error: "Enter the student's full name." };
  if (student.matricNumber.length < 2) return { error: "Enter the matriculation or registration number." };
  if (student.department.length < 2) return { error: "Enter the department." };
  if (!/^\d{4}\/\d{4}$/.test(student.session)) return { error: "Enter the session like 2026/2027." };
  const [first, second] = student.session.split("/").map(Number);
  if (second !== first + 1) return { error: "Enter the session like 2026/2027." };
  return { student };
}

/** Splits CSV text into rows, following the usual quoting rules spreadsheets use. */
export function splitCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"' && source[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
      continue;
    }
    if (ch === '"' && field.length === 0) quoted = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && source[i + 1] === "\n") i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter((cells) => cells.some((cell) => cell.trim() !== ""));
}

const HEADERS: Record<keyof RosterStudent, string[]> = {
  email: ["email", "email address", "student email", "e-mail"],
  fullName: ["full name", "name", "student name", "fullname", "names"],
  matricNumber: ["matric number", "matric no", "matric", "matriculation number", "registration number", "reg number", "reg no", "student number"],
  department: ["department", "dept"],
  session: ["session", "academic session"],
  course: ["course", "programme", "program", "course of study"],
};

function columnFor(header: string): keyof RosterStudent | null {
  const key = header.toLowerCase().replace(/[._]/g, " ").replace(/\s+/g, " ").trim();
  for (const [field, names] of Object.entries(HEADERS) as [keyof RosterStudent, string[]][]) {
    if (names.includes(key)) return field;
  }
  return null;
}

export type ParsedRoster = { students: RosterStudent[]; errors: RosterRowError[] };

/**
 * Reads a roster CSV. The first row must name the columns; the order doesn't matter.
 * Row numbers in errors match what the coordinator sees in their spreadsheet.
 * A default session fills rows whose session cell is empty.
 */
export function parseRosterCsv(text: string, defaultSession = ""): ParsedRoster | { error: string } {
  if (text.length > MAX_CSV_BYTES) return { error: "That file is too large. Split it into files under 1 MB." };
  const rows = splitCsv(text);
  if (rows.length < 2) return { error: "The file needs a header row and at least one student." };
  const columns = rows[0].map(columnFor);
  const missing = (["email", "fullName", "matricNumber", "department"] as const)
    .filter((field) => !columns.includes(field));
  if (!columns.includes("session") && !defaultSession) missing.push("session" as never);
  if (missing.length) {
    const names: Record<string, string> = {
      email: "Email", fullName: "Full name", matricNumber: "Matric number", department: "Department", session: "Session",
    };
    return { error: `The header row is missing: ${missing.map((m) => names[m]).join(", ")}.` };
  }
  if (rows.length - 1 > MAX_IMPORT_ROWS) return { error: `Upload at most ${MAX_IMPORT_ROWS} students at a time.` };

  const students: RosterStudent[] = [];
  const errors: RosterRowError[] = [];
  const seenEmails = new Map<string, number>();
  const seenMatric = new Map<string, number>();
  rows.slice(1).forEach((cells, index) => {
    const row = index + 2;
    const record: Record<string, string> = {};
    columns.forEach((field, column) => { if (field) record[field] = cells[column] ?? ""; });
    if (!record.session?.trim()) record.session = defaultSession;
    const checked = validateRosterStudent(record);
    if ("error" in checked) { errors.push({ row, message: checked.error }); return; }
    const { student } = checked;
    const emailRow = seenEmails.get(student.email);
    if (emailRow) { errors.push({ row, message: `Same email as row ${emailRow}.` }); return; }
    const matricKey = `${student.session}|${student.matricNumber}`;
    const matricRow = seenMatric.get(matricKey);
    if (matricRow) { errors.push({ row, message: `Same matric number as row ${matricRow}.` }); return; }
    seenEmails.set(student.email, row);
    seenMatric.set(matricKey, row);
    students.push(student);
  });
  return { students, errors };
}

export type WeekSummary = {
  signed: number;
  returned: number;
  waiting: number;
  missing: number;
  inProgress: number;
  total: number;
};

/**
 * Counts a placement's weeks for the school view. A week is missing when it has
 * ended with no entries and no sign-off; the school chases those students first.
 */
export function summarizeWeeks(weeks: PilotWeek[], today: string): WeekSummary {
  const summary: WeekSummary = { signed: 0, returned: 0, waiting: 0, missing: 0, inProgress: 0, total: weeks.length };
  for (const week of weeks) {
    if (week.state === "signed") summary.signed += 1;
    else if (week.state === "returned") summary.returned += 1;
    else if (week.state === "waiting") summary.waiting += 1;
    else if (week.state === "in_progress" && week.entries.length === 0 && week.end < today) summary.missing += 1;
    else if (week.state === "in_progress") summary.inProgress += 1;
  }
  return summary;
}

/** The one-line status a coordinator sees beside each student. */
export function studentStatus(
  student: { claim_status: string; active: boolean },
  placements: { summary: WeekSummary }[],
): "inactive" | "not_signed_in" | "no_supervisor" | "needs_attention" | "on_track" {
  if (!student.active || student.claim_status === "deactivated") return "inactive";
  if (student.claim_status !== "claimed") return "not_signed_in";
  if (placements.length === 0) return "no_supervisor";
  const problems = placements.some(({ summary }) => summary.missing > 0 || summary.returned > 0);
  return problems ? "needs_attention" : "on_track";
}

export const STUDENT_STATUS_LABEL: Record<ReturnType<typeof studentStatus>, string> = {
  inactive: "Removed",
  not_signed_in: "Hasn't signed in",
  no_supervisor: "No supervisor yet",
  needs_attention: "Needs attention",
  on_track: "On track",
};

/** A small CSV the coordinator can download, fill in and upload. */
export const ROSTER_TEMPLATE_CSV =
  "Email,Full name,Matric number,Department,Session,Course\n"
  + "chidi.okafor@example.edu.ng,Chidi Okafor,2021/CS/0042,Computer Science,2026/2027,B.Sc. Computer Science\n";
