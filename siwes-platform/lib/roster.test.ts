import { describe, expect, it } from "vitest";
import { buildWeeks } from "./pilot";
import {
  MAX_IMPORT_ROWS,
  parseRosterCsv,
  ROSTER_TEMPLATE_CSV,
  splitCsv,
  studentStatus,
  summarizeWeeks,
  validateRosterStudent,
} from "./roster";

const good = {
  email: " Chidi.Okafor@Example.EDU.ng ",
  fullName: "  Chidi   Okafor ",
  matricNumber: "2021/cs/0042",
  department: "Computer Science",
  session: "2026/2027",
};

describe("validateRosterStudent", () => {
  it("cleans a good record", () => {
    expect(validateRosterStudent(good)).toEqual({
      student: {
        email: "chidi.okafor@example.edu.ng",
        fullName: "Chidi Okafor",
        matricNumber: "2021/CS/0042",
        department: "Computer Science",
        session: "2026/2027",
        course: null,
      },
    });
  });

  it.each([
    [{ email: "not-an-email" }, "valid student email"],
    [{ fullName: "C" }, "full name"],
    [{ matricNumber: "" }, "matriculation"],
    [{ department: "" }, "department"],
    [{ session: "2026" }, "2026/2027"],
    [{ session: "2026/2028" }, "2026/2027"],
  ])("rejects %o", (change, message) => {
    const result = validateRosterStudent({ ...good, ...change });
    expect("error" in result && result.error).toContain(message);
  });

  it("accepts studentNumber as the matric number", () => {
    const result = validateRosterStudent({ ...good, matricNumber: undefined, studentNumber: "ab/1" });
    expect("student" in result && result.student.matricNumber).toBe("AB/1");
  });
});

describe("splitCsv", () => {
  it("handles quotes, commas, escaped quotes, CRLF and a byte-order mark", () => {
    expect(splitCsv('\uFEFFa,b\r\n"x, y","say ""hi"""\r\n\r\nlast,')).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"'],
      ["last", ""],
    ]);
  });

  it("keeps line breaks inside quoted cells", () => {
    expect(splitCsv('a\n"line one\nline two"\n')).toEqual([["a"], ["line one\nline two"]]);
  });
});

describe("parseRosterCsv", () => {
  it("reads the template", () => {
    const result = parseRosterCsv(ROSTER_TEMPLATE_CSV);
    expect(result).toMatchObject({ errors: [], students: [{ email: "chidi.okafor@example.edu.ng", course: "B.Sc. Computer Science" }] });
  });

  it("accepts columns in any order with common header names", () => {
    const csv = "Dept,Reg No,Names,E-mail\nAccounting,ACC/22/7,Ngozi Eze,ngozi@uni.edu.ng\n";
    const result = parseRosterCsv(csv, "2026/2027");
    expect(result).toMatchObject({
      errors: [],
      students: [{ email: "ngozi@uni.edu.ng", fullName: "Ngozi Eze", matricNumber: "ACC/22/7", department: "Accounting", session: "2026/2027" }],
    });
  });

  it("names the missing columns", () => {
    expect(parseRosterCsv("Email,Name\nx@y.ng,Xy\n")).toEqual({
      error: "The header row is missing: Matric number, Department, Session.",
    });
    expect(parseRosterCsv("Email,Name\n", "2026/2027")).toEqual({ error: "The file needs a header row and at least one student." });
  });

  it("reports bad rows by spreadsheet row number and keeps the good ones", () => {
    const csv = [
      "Email,Full name,Matric number,Department,Session",
      "a@uni.edu.ng,Ada A,M/1,Law,2026/2027",
      "bad-email,Bee B,M/2,Law,2026/2027",
      "A@uni.edu.ng,Ada Again,M/3,Law,2026/2027",
      "c@uni.edu.ng,Cee C,m/1,Law,2026/2027",
      "d@uni.edu.ng,Dee D,M/1,Law,2025/2026",
    ].join("\n");
    const result = parseRosterCsv(csv);
    if ("error" in result) throw new Error(result.error);
    expect(result.students.map((s) => s.email)).toEqual(["a@uni.edu.ng", "d@uni.edu.ng"]);
    expect(result.errors).toEqual([
      { row: 3, message: "Enter a valid student email." },
      { row: 4, message: "Same email as row 2." },
      { row: 5, message: "Same matric number as row 2." },
    ]);
  });

  it("uses the default session only where the cell is empty", () => {
    const csv = "Email,Full name,Matric number,Department,Session\na@u.ng,Ada A,M/1,Law,\nb@u.ng,Bee B,M/2,Law,2025/2026\n";
    const result = parseRosterCsv(csv, "2026/2027");
    if ("error" in result) throw new Error(result.error);
    expect(result.students.map((s) => s.session)).toEqual(["2026/2027", "2025/2026"]);
  });

  it("refuses files that are too long", () => {
    const rows = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `s${i}@u.ng,Student ${i},M/${i},Law,2026/2027`);
    expect(parseRosterCsv(`Email,Full name,Matric number,Department,Session\n${rows.join("\n")}`))
      .toEqual({ error: `Upload at most ${MAX_IMPORT_ROWS} students at a time.` });
    expect(parseRosterCsv("x".repeat(1_000_001))).toMatchObject({ error: expect.stringContaining("too large") });
  });
});

describe("summarizeWeeks and studentStatus", () => {
  const placement = { start_date: "2027-01-04", end_date: "2027-02-07" };
  const entry = (date: string) => ({ id: date, entry_date: date, description: "Worked on the network", status: "submitted" });
  const signoff = (week_start: string, decision: "approved" | "returned") =>
    ({ week_start, decision, remark: decision === "returned" ? "Add detail" : "", signer_name: "Ada", signed_at: "2027-01-10" });

  it("counts signed, returned, waiting, missing and current weeks", () => {
    const weeks = buildWeeks(
      placement,
      [entry("2027-01-05"), entry("2027-01-12"), entry("2027-01-19"), entry("2027-02-02")],
      [signoff("2027-01-04", "approved"), signoff("2027-01-11", "returned")],
      "2027-02-03",
    );
    // Week 3 has an entry and ended: waiting. Week 4 ended empty: missing. Week 5 is this week.
    expect(summarizeWeeks(weeks, "2027-02-03")).toEqual({ signed: 1, returned: 1, waiting: 1, missing: 1, inProgress: 1, total: 5 });
  });

  it("sorts a student into one status", () => {
    const clean = { summary: { signed: 2, returned: 0, waiting: 1, missing: 0, inProgress: 1, total: 4 } };
    const behind = { summary: { ...clean.summary, missing: 1 } };
    expect(studentStatus({ claim_status: "eligible", active: true }, [])).toBe("not_signed_in");
    expect(studentStatus({ claim_status: "claimed", active: true }, [])).toBe("no_supervisor");
    expect(studentStatus({ claim_status: "claimed", active: true }, [clean])).toBe("on_track");
    expect(studentStatus({ claim_status: "claimed", active: true }, [clean, behind])).toBe("needs_attention");
    expect(studentStatus({ claim_status: "deactivated", active: false }, [clean])).toBe("inactive");
  });
});
