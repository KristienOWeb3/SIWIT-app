import { describe, expect, it } from "vitest";
import { signInPath } from "./sign-in-path";

describe("signInPath", () => {
  it("keeps a same-site return path", () => {
    expect(signInPath("/account/logbook?week=3")).toBe("/account/sign-in?redirect_url=%2Faccount%2Flogbook%3Fweek%3D3");
  });
  it("drops anything that could leave the site", () => {
    expect(signInPath("https://example.com")).toBe("/account/sign-in");
    expect(signInPath("//example.com/x")).toBe("/account/sign-in");
    expect(signInPath(null)).toBe("/account/sign-in");
  });
  it("does not loop back to the sign-in page", () => {
    expect(signInPath("/account/sign-in")).toBe("/account/sign-in");
  });
});
