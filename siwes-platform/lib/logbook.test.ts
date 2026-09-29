import { describe, expect, it } from "vitest";
import { mondayOf, workedWeeks } from "./logbook";

describe("typed logbook weeks", () => {
  it("uses only actual recorded weeks and ends each chart on Saturday", () => {
    const weeks = workedWeeks([
      { date: "2026-09-29", summary: "Tested cables", skills: "Network diagnostics", status: "approved" },
      { date: "2026-10-13", summary: "Configured a switch", skills: "Switching", status: "submitted" },
      { date: "2026-10-20", summary: "Draft only", skills: "", status: "draft" },
    ], [{ date: "2026-09-29", time: "09:00", status: "confirmed" }], []);
    expect(weeks.map((week) => week.start)).toEqual(["2026-09-28", "2026-10-12"]);
    expect(weeks.map((week) => week.saturday)).toEqual(["2026-10-03", "2026-10-17"]);
    expect(weeks[0].days[1].entry?.summary).toBe("Tested cables");
    expect(weeks[0].confirmedDays).toBe(1);
    expect(weeks[0].days).toHaveLength(6);
  });

  it("rejects invalid dates and does not invent extra weeks", () => {
    expect(mondayOf("2026-02-30")).toBe("");
    expect(workedWeeks([], [], [])).toEqual([]);
  });

  it("keeps an actually recorded Sunday as an additional row", () => {
    const weeks = workedWeeks([{ date: "2026-10-04", summary: "Emergency maintenance", skills: "", status: "submitted" }], [], []);
    expect(weeks).toHaveLength(1);
    expect(weeks[0].days.at(-1)).toMatchObject({ label: "Sun (additional)", date: "2026-10-04" });
    expect(weeks[0].saturday).toBe("2026-10-03");
  });
});
