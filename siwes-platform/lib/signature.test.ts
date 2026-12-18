import { describe, expect, it } from "vitest";
import { SIGNATURE_MAX_CHARS, checkSignature } from "./signature";

// A real 1x1 transparent PNG.
const TINY_PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

describe("checkSignature", () => {
  it("accepts a PNG from the signature pad", () => {
    expect(checkSignature(TINY_PNG)).toEqual({ ok: true, image: TINY_PNG });
  });

  it("refuses anything that isn't a PNG data URL", () => {
    expect(checkSignature(undefined).ok).toBe(false);
    expect(checkSignature("https://example.com/sig.png").ok).toBe(false);
    expect(checkSignature("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=").ok).toBe(false);
  });

  it("refuses data that only claims to be a PNG", () => {
    const fake = "data:image/png;base64," + Buffer.from("<script>alert(1)</script>".repeat(4)).toString("base64");
    expect(checkSignature(fake)).toEqual({ ok: false, message: "That signature couldn't be read. Clear it and sign again." });
    expect(checkSignature("data:image/png;base64,not base64 at all!!").ok).toBe(false);
  });

  it("refuses a signature over the size limit", () => {
    const huge = TINY_PNG + "A".repeat(SIGNATURE_MAX_CHARS);
    expect(checkSignature(huge).ok).toBe(false);
  });
});
