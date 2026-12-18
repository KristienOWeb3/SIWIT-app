import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import LogbookDocument from "../app/logbook-document";
import { initialDemoState } from "./demo";
import { mondayOf, scheduledDayCount, workedWeeks } from "./logbook";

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

  it("keeps both assignment sign-offs in one worked week", () => {
    const reviews = [
      { weekStart: "2026-09-28", assignmentId: "old", status: "approved" as const, supervisorName: "Previous supervisor", feedback: "Old centre work", signature: "data:image/png;base64,b2xk", reviewedAt: "2026-10-01" },
      { weekStart: "2026-09-28", assignmentId: "new", status: "approved" as const, supervisorName: "New supervisor", feedback: "New centre work", signature: "data:image/png;base64,bmV3", reviewedAt: "2026-10-02" },
    ];
    const state = initialDemoState();
    state.entries = [{ date: "2026-09-28", assignmentId: "old", summary: "Old workplace task", skills: "", status: "approved" }, { date: "2026-09-30", assignmentId: "new", summary: "New workplace task", skills: "", status: "approved" }];
    state.weeklyReviews = reviews;
    const weeks = workedWeeks(state.entries, [], reviews);
    expect(weeks).toHaveLength(1);
    expect(weeks[0].reviews).toEqual(reviews);
    const html = renderToStaticMarkup(createElement(LogbookDocument, { state, evidence: [], role: "student", readonly: true }));
    expect(html).toContain("Previous supervisor");
    expect(html).toContain("New supervisor");
    expect(html).toContain('src="data:image/png;base64,b2xk"');
    expect(html).toContain('src="data:image/png;base64,bmV3"');
    expect(html.match(/class="logbook-week"/g)).toHaveLength(1);
  });

  it("keeps an actually recorded Sunday as an additional row", () => {
    const weeks = workedWeeks([{ date: "2026-10-04", summary: "Emergency maintenance", skills: "", status: "submitted" }], [], []);
    expect(weeks).toHaveLength(1);
    expect(weeks[0].days.at(-1)).toMatchObject({ label: "Sun (additional)", date: "2026-10-04" });
    expect(weeks[0].saturday).toBe("2026-10-03");
  });
});

describe("printed logbook", () => {
  const document = (options: { readonly?: boolean; role?: "student" | "supervisor" | "institution"; signed?: boolean } = {}) => {
    const state = initialDemoState();
    state.student = { ...state.student, institution: "Caritas University" }; // prints the Caritas school template
    state.entries = [{ date: "2026-09-29", summary: "Tested network cables", skills: "Diagnostics", status: "approved" }];
    state.weeklyReviews = options.signed ? [{ weekStart: "2026-09-28", status: "approved", feedback: "Good progress", supervisorName: "Reviewing supervisor", signature: "data:image/png;base64,d2Vla2x5", reviewedAt: "2026-10-05T09:30:00.000Z" }] : [];
    return renderToStaticMarkup(createElement(LogbookDocument, { state, workplace: state.workplaces[0], evidence: [], role: options.role ?? "student", readonly: options.readonly }));
  };

  it("includes each institution visit exactly once and gives only the ITF page the final marker", () => {
    const html = document();
    for (const visit of ["first", "second", "third"]) {
      expect(html.match(new RegExp(`General comments on ${visit} visit`, "g"))).toHaveLength(1);
      expect(html.match(new RegExp(`data-institution-visit="${visit}"`, "g"))).toHaveLength(1);
    }
    expect(html.match(/logbook-page-final/g)).toHaveLength(1);
    expect(html).toContain('class="logbook-page logbook-itf logbook-page-final"');
  });

  it("renders the completed institution export without form fields, signature editing or a print button", () => {
    const html = document({ role: "institution", readonly: true });
    expect(html).toContain("STUDENT&#x27;S TRAINING LOG BOOK");
    expect(html).not.toMatch(/<(?:button|input|select|textarea|fieldset)\b/);
    expect(html).not.toContain("logbook-controls");
    expect(html).not.toContain("logbook-edit");
  });

  it("prints the weekly review's own author, signature and actual review date", () => {
    const html = document({ signed: true });
    const review = html.slice(html.indexOf('class="logbook-weekly-review"'), html.indexOf('class="logbook-page logbook-visit"'));
    expect(review).toContain("Good progress");
    expect(review).toContain("Reviewing supervisor");
    expect(review).toContain('src="data:image/png;base64,d2Vla2x5"');
    expect(review).toContain("Date 5 Oct 2026");
    expect(review).not.toContain("Date 3 Oct 2026");
  });

  it("leaves an unreviewed week's supervisor signature and date blank", () => {
    const html = document();
    const review = html.slice(html.indexOf('class="logbook-weekly-review"'), html.indexOf('class="logbook-page logbook-visit"'));
    expect(review).toContain("logbook-signature-blank");
    expect(review).not.toContain("Recorded signature");
    expect(review).not.toContain("Date 3 Oct 2026");
  });

  it("uses Student assessment for supervisor input without showing student work-entry or printable pages", () => {
    const html = document({ role: "supervisor" });
    expect(html).toContain("Student assessment");
    expect(html).not.toContain("Logbook questions");
    expect(html).not.toContain("Description of work done");
    expect(html).not.toContain('class="logbook-page');
  });
});

describe("scheduledDayCount", () => {
  const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
  const weekFrom = (dates: string[]) =>
    workedWeeks(dates.map((date) => ({ date, summary: "x", skills: "", status: "submitted" as const })), [], [])[0];

  it("counts the agreed weekday names within a full week", () => {
    const week = weekFrom(["2026-09-29"]); // week of Monday 2026-09-28
    expect(scheduledDayCount(week, weekdays)).toBe(5);
    expect(scheduledDayCount(week, [...weekdays, "Saturday"])).toBe(6);
    expect(scheduledDayCount(week, undefined)).toBe(0);
    expect(scheduledDayCount(week, [])).toBe(0);
  });

  it("honours the training period at the start and end of the attachment", () => {
    const week = weekFrom(["2026-09-29"]);
    expect(scheduledDayCount(week, weekdays, "2026-09-30")).toBe(3); // Wed–Fri only
    expect(scheduledDayCount(week, weekdays, undefined, "2026-09-30")).toBe(3); // Mon–Wed only
  });

  it("never counts a recorded Sunday as a scheduled weekday", () => {
    const week = weekFrom(["2026-10-04"]); // Sunday of the week of 2026-09-28
    expect(week.days.at(-1)?.label).toBe("Sun (additional)");
    expect(scheduledDayCount(week, weekdays)).toBe(5);
    expect(scheduledDayCount(week, [...weekdays, "Saturday", "Sunday"])).toBe(7);
  });
});

describe("logbook prefill from known data", () => {
  const prefilledState = () => {
    const state = initialDemoState();
    state.student = { ...state.student, institution: "Caritas University" }; // prints the Caritas school template
    state.entries = [{ date: "2026-09-29", summary: "Configured switch ports", skills: "Networking", status: "approved" }];
    state.checkIns = [{ date: "2026-09-29", status: "confirmed" }];
    state.placement = {
      workplaceId: "enugu-tech", status: "ended", location: { label: "Studio", address: "Independence Layout, Enugu" },
      id: "placement-test", businessId: "coal-city", siteId: "branch-enugu",
      supervisorEmail: "coal-owner@example.test", supervisorName: "Chidi Owner",
      periodStart: "2026-09-28", periodEnd: "2026-10-30",
      scheduledDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], declinedWorkplaceIds: [],
      snapshot: {
        version: 1, recordedAt: "2026-09-28T00:00:00.000Z", businessName: "Coal City Digital Studio", siteName: "Studio",
        address: "Independence Layout, Enugu", supervisorName: "Chidi Owner", supervisorEmail: "coal-owner@example.test",
        trainingActivities: ["Network diagnostics", "Switch configuration"], studentName: "Amara Okafor",
        institutionName: "Caritas University", institutionId: "caritas", course: "Computer Engineering",
      },
    };
    return state;
  };
  const workplace = { id: "enugu-tech", name: "Coal City Digital Studio", state: "Enugu", city: "Enugu", address: "Independence Layout, Enugu", sector: "Software", relatedCourses: ["Computer Engineering"], description: "Fictional networks training lab.", label: "Demo listing" as const };

  it("fills jobs, organisation description and the attendance ratio from state without manual entry", () => {
    const html = renderToStaticMarkup(createElement(LogbookDocument, { state: prefilledState(), workplace, evidence: [], role: "institution", readonly: true }));
    expect(html).toContain("Network diagnostics, Switch configuration"); // jobs/productions from training activities
    expect(html).toContain("Fictional networks training lab."); // organisation description from the workplace profile
    expect(html).toContain("1 / 5"); // one confirmed day over five agreed weekdays, no hand-typed denominator
  });
});
