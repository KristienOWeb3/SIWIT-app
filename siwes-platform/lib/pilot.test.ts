import { describe, expect, it } from "vitest";
import {
  addDays,
  buildWeeks,
  canSignWeek,
  entryDateProblem,
  generateSupervisionCode,
  hashSupervisionCode,
  isDate,
  lagosToday,
  mondayOf,
  normalizeSupervisionCode,
  validateCodeTerms,
} from "./pilot";

const terms = {
  supervisorEmail: " Ada.Eze@Firm.com ",
  supervisorName: "Ada Eze",
  workplaceName: "Firm Ltd",
  workplaceAddress: "12 Okpara Avenue, Enugu",
  periodStart: "2027-01-11",
  periodEnd: "2027-04-30",
};

describe("supervision codes", () => {
  it("makes readable codes that survive retyping", () => {
    const code = generateSupervisionCode();
    expect(code).toMatch(/^[A-HJ-KM-NP-Z2-9]{4}-[A-HJ-KM-NP-Z2-9]{4}$/);
    expect(normalizeSupervisionCode(code.toLowerCase().replace("-", " "))).toBe(code);
    expect(normalizeSupervisionCode(code.replace("-", ""))).toBe(code);
  });

  it("rejects codes with the wrong length or confusable characters", () => {
    expect(normalizeSupervisionCode("ABCD-EFG")).toBeNull();
    expect(normalizeSupervisionCode("ABCD-EFG0")).toBeNull();
    expect(normalizeSupervisionCode("ABCD-EFGI")).toBeNull();
    expect(normalizeSupervisionCode(undefined)).toBeNull();
  });

  it("stores a stable SHA-256 digest, never the code", async () => {
    const a = await hashSupervisionCode("K7QM-3XRP");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashSupervisionCode("K7QM-3XRP")).toBe(a);
    expect(await hashSupervisionCode("K7QM-3XRQ")).not.toBe(a);
  });
});

describe("dates", () => {
  it("checks real calendar dates", () => {
    expect(isDate("2027-02-28")).toBe(true);
    expect(isDate("2027-02-30")).toBe(false);
    expect(isDate("27-02-01")).toBe(false);
  });

  it("finds the Monday of any day", () => {
    expect(mondayOf("2027-01-11")).toBe("2027-01-11");
    expect(mondayOf("2027-01-17")).toBe("2027-01-11");
    expect(mondayOf("2027-01-18")).toBe("2027-01-18");
    expect(addDays("2027-01-31", 1)).toBe("2027-02-01");
  });

  it("uses Lagos time for today", () => {
    expect(lagosToday(new Date("2027-01-10T23:30:00Z"))).toBe("2027-01-11");
    expect(lagosToday(new Date("2027-01-10T22:30:00Z"))).toBe("2027-01-10");
  });
});

describe("validateCodeTerms", () => {
  it("cleans valid terms", () => {
    const result = validateCodeTerms(terms, "student@caritas.edu.ng");
    expect(result).toEqual({ terms: { ...terms, supervisorEmail: "ada.eze@firm.com" } });
  });

  it("refuses the student's own email as supervisor", () => {
    expect(validateCodeTerms({ ...terms, supervisorEmail: "Student@Caritas.edu.ng" }, "student@caritas.edu.ng"))
      .toEqual({ error: "Your supervisor must use a different email from yours." });
  });

  it("refuses bad dates and overly long placements", () => {
    expect(validateCodeTerms({ ...terms, periodEnd: "2027-01-01" }, "s@x.ng")).toHaveProperty("error");
    expect(validateCodeTerms({ ...terms, periodEnd: "2028-06-01" }, "s@x.ng")).toHaveProperty("error");
    expect(validateCodeTerms({ ...terms, supervisorEmail: "not-an-email" }, "s@x.ng")).toHaveProperty("error");
  });
});

describe("weeks", () => {
  const placement = { start_date: "2027-01-13", end_date: "2027-02-02" };
  const entries = [
    { id: "e1", entry_date: "2027-01-13", description: "Set up the network rack", status: "approved" },
    { id: "e2", entry_date: "2027-01-19", description: "Crimped twenty cables", status: "submitted" },
    { id: "e3", entry_date: "2027-01-26", description: "Configured the router", status: "needs_changes" },
  ];
  const signoffs = [
    { week_start: "2027-01-11", decision: "approved" as const, remark: "", signer_name: "Ada Eze", signed_at: "2027-01-17" },
    { week_start: "2027-01-25", decision: "returned" as const, remark: "Add detail", signer_name: "Ada Eze", signed_at: "2027-01-31" },
  ];

  it("splits a placement into Monday weeks with states", () => {
    const weeks = buildWeeks(placement, entries, signoffs, "2027-01-28");
    expect(weeks.map((w) => [w.number, w.start, w.state])).toEqual([
      [1, "2027-01-11", "signed"],
      [2, "2027-01-18", "waiting"],
      [3, "2027-01-25", "returned"],
      [4, "2027-02-01", "not_started"],
    ]);
    expect(weeks[1].entries.map((e) => e.id)).toEqual(["e2"]);
  });

  it("only lets a started week with entries be signed once", () => {
    const weeks = buildWeeks(placement, entries, signoffs, "2027-01-28");
    expect(canSignWeek(weeks[0], "2027-01-28")).toBe("This week is already signed.");
    expect(canSignWeek(weeks[1], "2027-01-28")).toBeNull();
    expect(canSignWeek(weeks[2], "2027-01-28")).toBeNull();
    expect(canSignWeek(weeks[3], "2027-01-28")).toBe("This week has not started yet.");
    expect(canSignWeek(buildWeeks(placement, [], [], "2027-01-28")[1], "2027-01-28"))
      .toBe("There are no entries to sign for this week.");
    expect(canSignWeek(undefined, "2027-01-28")).toBe("That week is not part of this placement.");
  });

  it("keeps entries inside the placement, up to today, out of signed weeks", () => {
    const signed = ["2027-01-11"];
    expect(entryDateProblem("2027-01-20", placement, "2027-01-28", signed)).toBeNull();
    expect(entryDateProblem("2027-01-12", placement, "2027-01-28", signed)).toBe("That date is outside your placement.");
    expect(entryDateProblem("2027-01-14", placement, "2027-01-28", signed)).toBe("Your supervisor has already signed that week.");
    expect(entryDateProblem("2027-01-29", placement, "2027-01-28", signed)).toBe("You can't write an entry for a future date.");
    expect(entryDateProblem("soon", placement, "2027-01-28", signed)).toBe("Choose the date of the work.");
  });
});
