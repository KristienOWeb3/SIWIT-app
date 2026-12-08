/** Week-by-week view of a training record, used by the redesigned workspace layouts. */
import type { DemoEntry, DemoPlacement, DemoState, DemoWeeklyReview } from "./demo";

export type DayStatus = "saved" | "draft" | "returned" | "missing" | "today" | "next" | "off" | "none";
export type WeekStatus = "signed" | "waiting" | "returned" | "in_progress" | "not_started";

export interface TrainingDay {
  date: string;
  short: string;
  status: DayStatus;
  entry?: DemoEntry;
  scheduled: boolean;
}

export interface TrainingWeek {
  start: string;
  end: string;
  number: number;
  days: TrainingDay[];
  status: WeekStatus;
  review?: DemoWeeklyReview;
  entries: DemoEntry[];
}

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function mondayOf(date: string) {
  const day = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(day.getTime())) return "";
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number) {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

export function weekNumber(periodStart: string | undefined, date: string) {
  if (!periodStart) return 1;
  const diff = (Date.parse(`${mondayOf(date)}T00:00:00Z`) - Date.parse(`${mondayOf(periodStart)}T00:00:00Z`)) / 86_400_000;
  return Math.max(1, Math.floor(diff / 7) + 1);
}

export function totalWeeks(placement?: Pick<DemoPlacement, "periodStart" | "periodEnd">) {
  if (!placement?.periodStart || !placement.periodEnd) return 0;
  return weekNumber(placement.periodStart, placement.periodEnd);
}

export function isSigned(review?: DemoWeeklyReview) {
  return !!review && review.status === "approved" && !!review.signature && !!review.reviewedAt;
}

/** Builds one calendar week of the record, marking each agreed workday. */
export function buildWeek(state: DemoState, placement: DemoPlacement | undefined, monday: string, today: string): TrainingWeek {
  const scheduled = placement?.scheduledDays?.length ? placement.scheduledDays : DAY_NAMES.slice(0, 5);
  const days: TrainingDay[] = DAY_NAMES.map((name, index) => {
    const date = addDays(monday, index);
    const entry = state.entries.find((item) => item.date === date);
    const inPeriod = (!placement?.periodStart || date >= placement.periodStart) && (!placement?.periodEnd || date <= placement.periodEnd);
    const isScheduled = scheduled.includes(name) && inPeriod;
    let status: DayStatus;
    if (entry?.status === "needs_changes") status = "returned";
    else if (entry?.status === "draft") status = "draft";
    else if (entry) status = "saved";
    else if (!isScheduled) status = "off";
    // Before any placement starts nothing is owed, so past days are neutral, not missing.
    else if (!placement?.periodStart) status = date === today ? "today" : "none";
    else if (date === today) status = "today";
    else if (date < today) status = "missing";
    else status = "next";
    return { date, short: name.slice(0, 3), status, entry, scheduled: isScheduled };
  }).filter((day) => day.scheduled || !!day.entry);
  const entries = days.flatMap((day) => (day.entry ? [day.entry] : []));
  const review = [...state.weeklyReviews].reverse().find((item) => item.weekStart === monday);
  let status: WeekStatus;
  if (isSigned(review)) status = "signed";
  else if (review?.status === "needs_changes" || entries.some((item) => item.status === "needs_changes")) status = "returned";
  else if (entries.length && entries.every((item) => item.status === "submitted" || item.status === "approved") && !days.some((day) => day.status === "missing" || day.status === "today" || day.status === "next")) status = "waiting";
  else if (entries.length) status = "in_progress";
  else status = "not_started";
  return { start: monday, end: addDays(monday, 4), number: weekNumber(placement?.periodStart, monday), days, status, review, entries };
}

/** Every week from the start of the placement up to and including the given date. */
export function weeksSoFar(state: DemoState, placement: DemoPlacement | undefined, today: string): TrainingWeek[] {
  if (!placement?.periodStart) return [];
  const last = placement.periodEnd && placement.periodEnd < today ? placement.periodEnd : today;
  const weeks: TrainingWeek[] = [];
  for (let monday = mondayOf(placement.periodStart); monday && monday <= last; monday = addDays(monday, 7)) {
    weeks.push(buildWeek(state, placement, monday, today));
    if (weeks.length > 60) break;
  }
  return weeks;
}

export const WEEK_STATUS_LABEL: Record<WeekStatus, string> = {
  signed: "Signed",
  waiting: "Waiting for sign-off",
  returned: "Returned",
  in_progress: "In progress",
  not_started: "Not started",
};

export const DAY_STATUS_LABEL: Record<DayStatus, string> = {
  saved: "Saved",
  draft: "Draft",
  returned: "Returned",
  missing: "Missing",
  today: "Today",
  next: "Next",
  off: "Off",
  none: "Not yet",
};
