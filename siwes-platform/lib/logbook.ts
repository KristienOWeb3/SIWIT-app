import type { DemoCheckIn, DemoEntry, DemoWeeklyReview } from "./demo";

export type WorkedWeek = {
  start: string;
  saturday: string;
  days: { date: string; label: string; entry?: DemoEntry; checkIn?: DemoCheckIn }[];
  confirmedDays: number;
  review?: DemoWeeklyReview;
  reviews: DemoWeeklyReview[];
};

function addDays(date: string, count: number) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + count);
  return value.toISOString().slice(0, 10);
}

export function mondayOf(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "";
  const value = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(value.getTime()) || value.toISOString().slice(0, 10) !== date) return "";
  return addDays(date, -((value.getUTCDay() + 6) % 7));
}

export function workedWeeks(entries: DemoEntry[], checkIns: DemoCheckIn[], reviews: DemoWeeklyReview[]): WorkedWeek[] {
  const starts = [...new Set([
    ...entries.filter((entry) => entry.status !== "draft").map((entry) => mondayOf(entry.date)),
    ...checkIns.map((checkIn) => mondayOf(checkIn.date)),
  ].filter(Boolean))].sort();
  return starts.map((start) => {
    const hasSundayRecord = entries.some((item) => item.date === addDays(start, 6) && item.status !== "draft") || checkIns.some((item) => item.date === addDays(start, 6));
    const labels = hasSundayRecord ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun (additional)"] : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const days = labels.map((label, index) => {
      const date = addDays(start, index);
      return { date, label, entry: entries.find((item) => item.date === date && item.status !== "draft"), checkIn: checkIns.find((item) => item.date === date) };
    });
    const weekReviews = reviews.filter((item) => item.weekStart === start);
    return { start, saturday: addDays(start, 5), days, confirmedDays: days.filter((day) => day.checkIn?.status === "confirmed").length, review: weekReviews[0], reviews: weekReviews };
  });
}

const WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Scheduled training days in this week, derived from the placement's agreed day names and training period.
 *  Lets the attendance register compute "days present / scheduled days" from known data instead of a hand-typed denominator. */
export function scheduledDayCount(week: WorkedWeek, scheduledDayNames: string[] | undefined, periodStart?: string, periodEnd?: string): number {
  if (!scheduledDayNames?.length) return 0;
  const names = new Set(scheduledDayNames);
  return week.days.filter((day) => {
    if (periodStart && day.date < periodStart) return false;
    if (periodEnd && day.date > periodEnd) return false;
    const parsed = new Date(`${day.date}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return false;
    return names.has(WEEKDAY_NAMES[(parsed.getUTCDay() + 6) % 7]);
  }).length;
}
