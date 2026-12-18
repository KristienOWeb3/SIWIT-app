import { describe, expect, it } from "vitest";
import type { PilotWeek } from "./pilot";
import { atRisk, cohorts, concernsFor, csvCell, reportCsv, type ReportPlacement, type ReportStudent } from "./reports";
import { summarizeWeeks } from "./roster";

const TODAY = "2027-02-15"; // a Monday

function week(number: number, start: string, end: string, state: PilotWeek["state"], entries = state === "in_progress" && end < TODAY ? 0 : 1): PilotWeek {
  return { number, start, end, state, entries: Array.from({ length: entries }, (_, i) => ({ id: `${start}-${i}`, entry_date: start, description: "Work", status: "submitted" })) };
}

function placement(weeks: PilotWeek[], end_date = "2027-04-30"): ReportPlacement {
  return { start_date: weeks[0]?.start ?? "2027-01-11", end_date, workplace_name: "Firm Ltd", supervisor_name: "Ada Eze", supervisor_email: "ada@firm.com", weeks, summary: summarizeWeeks(weeks, TODAY) };
}

function student(overrides: Partial<ReportStudent> = {}): ReportStudent {
  return {
    id: "s1", email: "chidi@caritas.edu.ng", full_name: "Chidi Okafor", student_number: "CS/1", department: "Computer Science",
    session: "2026/2027", claim_status: "claimed", active: true, status: "on_track", placements: [], ...overrides,
  };
}

const ON_TRACK = placement([
  week(1, "2027-01-25", "2027-01-31", "signed"),
  week(2, "2027-02-01", "2027-02-07", "signed"),
  week(3, "2027-02-08", "2027-02-14", "waiting"),
  week(4, "2027-02-15", "2027-02-21", "in_progress"),
]);

describe("concernsFor", () => {
  it("has nothing to say about a student on track", () => {
    expect(concernsFor(student({ placements: [ON_TRACK] }), TODAY)).toBeNull();
  });

  it("explains each problem in plain words", () => {
    const behind = placement([
      week(1, "2027-01-11", "2027-01-17", "waiting"),
      week(2, "2027-01-18", "2027-01-24", "in_progress", 0),
      week(3, "2027-01-25", "2027-01-31", "returned"),
      week(4, "2027-02-01", "2027-02-07", "in_progress", 0),
    ]);
    const concern = concernsFor(student({ status: "needs_attention", placements: [behind] }), TODAY);
    expect(concern?.reasons).toEqual([
      "2 weeks with no entries",
      "1 week returned for changes",
      "1 week waiting over 7 days for the supervisor",
    ]);
  });

  it("flags a placement that ended with weeks unsigned", () => {
    const ended = placement([week(1, "2027-01-04", "2027-01-10", "signed"), week(2, "2027-01-11", "2027-01-17", "returned")], "2027-01-15");
    expect(concernsFor(student({ placements: [ended] }), TODAY)?.reasons).toContain("Placement ended with 1 week unsigned");
  });

  it("covers students who haven't started and ignores removed ones", () => {
    expect(concernsFor(student({ claim_status: "eligible", status: "not_signed_in" }), TODAY)?.reasons).toEqual(["Hasn't signed in to SIWIT"]);
    expect(concernsFor(student({ status: "no_supervisor" }), TODAY)?.reasons).toEqual(["No workplace supervisor connected"]);
    expect(concernsFor(student({ active: false, status: "inactive", claim_status: "deactivated" }), TODAY)).toBeNull();
  });
});

describe("atRisk", () => {
  it("puts missing weeks ahead of a student who hasn't signed in", () => {
    const missing = placement([week(1, "2027-02-01", "2027-02-07", "in_progress", 0)]);
    const list = atRisk([
      student({ id: "a", full_name: "Amaka", claim_status: "eligible", status: "not_signed_in" }),
      student({ id: "b", full_name: "Bayo", status: "needs_attention", placements: [missing] }),
      student({ id: "c", full_name: "Chidi", placements: [ON_TRACK] }),
    ], TODAY);
    expect(list.map(({ student: s }) => s.id)).toEqual(["b", "a"]);
  });
});

describe("cohorts", () => {
  it("groups by session and department and counts weeks that have ended", () => {
    const rows = cohorts([
      student({ id: "a", placements: [ON_TRACK] }),
      student({ id: "b", claim_status: "eligible", status: "not_signed_in" }),
      student({ id: "c", department: "Law", session: null }),
      student({ id: "d", active: false, status: "inactive" }),
    ], TODAY);
    expect(rows).toEqual([
      { session: "No session given", department: "Law", students: 1, signedIn: 1, withSupervisor: 0, weeksDue: 0, weeksSigned: 0, completion: null, atRisk: 1 },
      { session: "2026/2027", department: "Computer Science", students: 2, signedIn: 1, withSupervisor: 1, weeksDue: 3, weeksSigned: 2, completion: 67, atRisk: 1 },
    ].sort((x, y) => y.session.localeCompare(x.session)));
  });
});

describe("CSV", () => {
  it("quotes commas and stops cells running as spreadsheet formulas", () => {
    expect(csvCell("Okafor, Chidi")).toBe('"Okafor, Chidi"');
    expect(csvCell('Said "hi"')).toBe('"Said ""hi"""');
    expect(csvCell("=HYPERLINK(\"http://x\")")).toBe("\"'=HYPERLINK(\"\"http://x\"\")\"");
    expect(csvCell("+2348000000000")).toBe("'+2348000000000");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvCell(null)).toBe("");
  });

  it("writes one row per student with their concerns", () => {
    const csv = reportCsv([
      student({ placements: [ON_TRACK] }),
      student({ id: "b", email: "bayo@caritas.edu.ng", full_name: "=cmd", claim_status: "eligible", status: "not_signed_in" }),
    ], TODAY);
    expect(csv.startsWith("\uFEFFFull name,Email,")).toBe(true);
    const lines = csv.slice(1).trimEnd().split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[1]).toBe("Chidi Okafor,chidi@caritas.edu.ng,CS/1,Computer Science,2026/2027,On track,Firm Ltd,Ada Eze,,3,2,0,0,1,");
    expect(lines[2]).toBe("'=cmd,bayo@caritas.edu.ng,CS/1,Computer Science,2026/2027,Hasn't signed in,,,,,,,,,Hasn't signed in to SIWIT");
  });
});
