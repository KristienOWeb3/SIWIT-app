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

  it("does not falsely match distinct photos with non-dataUrl or empty strings", () => {
    const urlImg: EvidenceImage = { name: "site_visit.jpg", dataUrl: "https://example.com/site.jpg", date: "2026-09-28" };
    const distinctUrlImg: EvidenceImage = { name: "lab_work.jpg", dataUrl: "https://example.com/lab.jpg", date: "2026-10-06" };
    expect(duplicateEvidenceWeek([urlImg], distinctUrlImg, "2026-09-28")).toBeNull();

    const emptyImg: EvidenceImage = { name: "img_a.jpg", dataUrl: "", date: "2026-09-28" };
    const distinctEmptyImg: EvidenceImage = { name: "img_b.jpg", dataUrl: "", date: "2026-10-06" };
    expect(duplicateEvidenceWeek([emptyImg], distinctEmptyImg, "2026-09-28")).toBeNull();
  });

  it("detects cross-week duplicate when exact URL is reused", () => {
    const urlImg: EvidenceImage = { name: "site_visit.jpg", dataUrl: "https://example.com/site.jpg", date: "2026-09-28" };
    const reusedUrlImg: EvidenceImage = { name: "renamed_site.jpg", dataUrl: "https://example.com/site.jpg", date: "2026-10-06" };
    expect(duplicateEvidenceWeek([urlImg], reusedUrlImg, "2026-09-28")).toBe(1);
  });
});

