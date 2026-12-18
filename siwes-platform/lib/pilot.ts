/**
 * Live pilot journey: rules shared by the server route and the logbook workspace.
 *
 * A student issues a one-time supervision code naming their workplace supervisor's
 * email, workplace and dates. Only the person signed in with that email can redeem
 * it, which creates the placement. The student then writes daily entries and the
 * supervisor signs or returns each week. Only a SHA-256 digest of a code is stored.
 */

export const CODE_LIFETIME_HOURS = 24;
export const MAX_PLACEMENT_DAYS = 400;
export const ENTRY_MIN = 10;
export const ENTRY_MAX = 5000;
export const REMARK_MAX = 1000;

// No 0/O, 1/I/L, so codes survive being read aloud or typed from a phone screen.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type WeekState = "signed" | "returned" | "waiting" | "in_progress" | "not_started";

export type PilotEntry = {
  id: string;
  entry_date: string;
  description: string;
  status: string;
  reviewer_note?: string | null;
}

export type PilotSignoff = {
  week_start: string;
  decision: "approved" | "returned";
  remark: string;
  signer_name: string;
  signed_at: string;
  /** Set when the supervisor drew a signature; older sign-offs have none. */
  signature_id?: string | null;
}

export type PilotWeek = {
  number: number;
  start: string;
  end: string;
  state: WeekState;
  entries: PilotEntry[];
  signoff?: PilotSignoff;
}

/** A readable one-time code, shown to the student once, e.g. "K7QM-3XRP". */
export function generateSupervisionCode(random: (size: number) => Uint8Array = randomBytes): string {
  const bytes = random(CODE_LENGTH);
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i += 1) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

function randomBytes(size: number): Uint8Array {
  const bytes = new Uint8Array(size);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

/** Accepts what a supervisor types: any case, spaces or a missing dash. */
export function normalizeSupervisionCode(input: unknown): string | null {
  const compact = String(input ?? "").toUpperCase().replace(/[\s-]/g, "");
  if (compact.length !== CODE_LENGTH || [...compact].some((ch) => !CODE_ALPHABET.includes(ch))) return null;
  return `${compact.slice(0, 4)}-${compact.slice(4)}`;
}

export async function hashSupervisionCode(code: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function normalizeEmail(input: unknown): string {
  return String(input ?? "").trim().toLowerCase();
}

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !DATE.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === value;
}

export function addDays(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

export function mondayOf(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

/** Today's date in Nigeria (WAT, UTC+1), which is what students and supervisors see. */
export function lagosToday(now = new Date()): string {
  return new Date(now.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10);
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export type CodeTerms = {
  supervisorEmail: string;
  supervisorName: string;
  workplaceName: string;
  workplaceAddress: string;
  periodStart: string;
  periodEnd: string;
}

/** Checks what a student enters before a code is issued. Returns the cleaned terms or a message. */
export function validateCodeTerms(body: Record<string, unknown>, studentEmail: string): { terms: CodeTerms } | { error: string } {
  const terms: CodeTerms = {
    supervisorEmail: normalizeEmail(body.supervisorEmail),
    supervisorName: String(body.supervisorName ?? "").trim().slice(0, 120),
    workplaceName: String(body.workplaceName ?? "").trim().slice(0, 160),
    workplaceAddress: String(body.workplaceAddress ?? "").trim().slice(0, 300),
    periodStart: String(body.periodStart ?? ""),
    periodEnd: String(body.periodEnd ?? ""),
  };
  if (!EMAIL.test(terms.supervisorEmail)) return { error: "Enter your supervisor's email address." };
  if (terms.supervisorEmail === normalizeEmail(studentEmail)) return { error: "Your supervisor must use a different email from yours." };
  if (terms.supervisorName.length < 2) return { error: "Enter your supervisor's name." };
  if (terms.workplaceName.length < 2) return { error: "Enter the workplace name." };
  if (terms.workplaceAddress.length < 5) return { error: "Enter the workplace address." };
  if (!isDate(terms.periodStart) || !isDate(terms.periodEnd) || terms.periodEnd < terms.periodStart) {
    return { error: "Enter valid start and end dates." };
  }
  if (daysBetween(terms.periodStart, terms.periodEnd) > MAX_PLACEMENT_DAYS) {
    return { error: "A placement can last at most 400 days." };
  }
  return { terms };
}

/** Splits a placement into Monday-to-Sunday weeks with each week's entries and sign-off. */
export function buildWeeks(
  placement: { start_date: string; end_date: string },
  entries: PilotEntry[],
  signoffs: PilotSignoff[],
  today: string,
): PilotWeek[] {
  const weeks: PilotWeek[] = [];
  const last = mondayOf(placement.end_date);
  let start = mondayOf(placement.start_date);
  for (let number = 1; start <= last && number <= 60; number += 1) {
    const end = addDays(start, 6);
    const weekEntries = entries
      .filter((e) => e.entry_date >= start && e.entry_date <= end)
      .sort((a, b) => a.entry_date.localeCompare(b.entry_date));
    const signoff = signoffs.find((s) => s.week_start === start);
    let state: WeekState;
    if (signoff?.decision === "approved") state = "signed";
    else if (signoff?.decision === "returned") state = "returned";
    else if (start > today) state = "not_started";
    else if (weekEntries.length > 0 && end < today) state = "waiting";
    else state = weekEntries.length > 0 || start <= today ? "in_progress" : "not_started";
    weeks.push({ number, start, end, state, entries: weekEntries, signoff });
    start = addDays(start, 7);
  }
  return weeks;
}

export const WEEK_STATE_LABEL: Record<WeekState, string> = {
  signed: "Signed",
  returned: "Returned",
  waiting: "Waiting for supervisor",
  in_progress: "In progress",
  not_started: "Not started",
};

/**
 * A week can be signed once it has started, has at least one entry and is not already
 * signed. A returned week can be signed again after the student adds or fixes entries.
 */
export function canSignWeek(week: PilotWeek | undefined, today: string): string | null {
  if (!week) return "That week is not part of this placement.";
  if (week.start > today) return "This week has not started yet.";
  if (week.state === "signed") return "This week is already signed.";
  if (week.entries.length === 0) return "There are no entries to sign for this week.";
  return null;
}

/** Students can add or change entries only on days inside the placement, up to today, in weeks not yet signed. */
export function entryDateProblem(
  date: unknown,
  placement: { start_date: string; end_date: string },
  today: string,
  signedWeekStarts: string[],
): string | null {
  if (!isDate(date)) return "Choose the date of the work.";
  if (date < placement.start_date || date > placement.end_date) return "That date is outside your placement.";
  if (date > today) return "You can't write an entry for a future date.";
  if (signedWeekStarts.includes(mondayOf(date))) return "Your supervisor has already signed that week.";
  return null;
}
