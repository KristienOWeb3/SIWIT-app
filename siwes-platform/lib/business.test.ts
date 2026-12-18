import { describe, expect, it } from "vitest";
import { checkBusiness, formatCac, normalizeCac } from "./business";

const FORM = {
  name: "Firm Ltd", cacNumber: "rc 123-4567", address: "12 Okpara Avenue, Enugu", phone: "+234 803 000 0000",
  sites: [{ name: "Head office", address: "12 Okpara Avenue, Enugu" }],
};

describe("CAC numbers", () => {
  it("accepts the shapes CAC issues and tidies them", () => {
    expect(normalizeCac("rc 123-4567")).toBe("RC1234567");
    expect(normalizeCac("BN 3456789")).toBe("BN3456789");
    expect(normalizeCac("IT/12345")).toBe("IT12345");
    expect(formatCac("RC1234567")).toBe("RC 1234567");
  });

  it("refuses anything else", () => {
    expect(normalizeCac("1234567")).toBeNull();
    expect(normalizeCac("RC")).toBeNull();
    expect(normalizeCac("RC123456789")).toBeNull();
    expect(normalizeCac("XX123")).toBeNull();
    expect(normalizeCac(42)).toBeNull();
  });
});

describe("checkBusiness", () => {
  it("accepts a complete form", () => {
    const checked = checkBusiness(FORM);
    expect(checked).toEqual({ ok: true, value: { ...FORM, cacNumber: "RC1234567" } });
  });

  it("needs at least one site, with distinct names", () => {
    expect(checkBusiness({ ...FORM, sites: [] })).toEqual({ ok: false, message: "Add at least one site where students will work." });
    const twice = checkBusiness({ ...FORM, sites: [FORM.sites[0], { name: "head office", address: "4 Market Road, Aba" }] });
    expect(twice.ok).toBe(false);
  });

  it("explains a bad CAC number or phone", () => {
    expect(checkBusiness({ ...FORM, cacNumber: "12345" })).toEqual({ ok: false, message: "Enter the CAC registration number, such as RC 1234567 or BN 3456789." });
    expect(checkBusiness({ ...FORM, phone: "call me" }).ok).toBe(false);
  });
});
