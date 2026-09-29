import { describe, expect, it } from "vitest";
import { duplicateEvidenceWeek, type EvidenceImage } from "./evidence";

describe("weekly evidence image reuse", () => {
  const first: EvidenceImage = { name: "IMG-20260928-WA0070.jpg", dataUrl: "data:image/jpeg;base64,first", date: "2026-09-28" };

  it("rejects the same filename across worked weeks and identifies the original week", () => {
    expect(duplicateEvidenceWeek([first], { ...first, date: "2026-10-05" }, "2026-09-28")).toBe(1);
  });

  it("rejects renamed copies by image content, but allows a different photo", () => {
    expect(duplicateEvidenceWeek([first], { name: "renamed.jpg", dataUrl: first.dataUrl, date: "2026-10-06" }, "2026-09-28")).toBe(1);
    expect(duplicateEvidenceWeek([first], { name: "renamed.png", dataUrl: "data:image/png;base64,first", date: "2026-10-06" }, "2026-09-28")).toBe(1);
    expect(duplicateEvidenceWeek([first], { name: "new.jpg", dataUrl: "data:image/jpeg;base64,new", date: "2026-10-06" }, "2026-09-28")).toBeNull();
  });

  it("does not apply the cross-week rule to uploads in the same week", () => {
    expect(duplicateEvidenceWeek([first], { ...first, date: "2026-10-01" }, "2026-09-28")).toBeNull();
  });
});
