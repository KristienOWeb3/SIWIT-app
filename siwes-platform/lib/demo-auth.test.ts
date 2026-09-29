import { describe, expect, it } from "vitest";
import { findAccount, inviteAccount, revokeAccount, seedAccounts, signUpAccount } from "./demo-auth";

describe("browser-local account directory", () => {
  it("routes seeded emails to distinct roles", () => {
    const accounts = seedAccounts();
    expect(findAccount(accounts, "AMARA@example.test")?.role).toBe("student");
    expect(findAccount(accounts, "school@example.test")?.role).toBe("institution");
    expect(findAccount(accounts, "supervisor@example.test")?.role).toBe("supervisor");
  });

  it("lets an owner invite and revoke a branch supervisor", () => {
    const invited = inviteAccount(seedAccounts(), { email: "branch@example.test", role: "supervisor", name: "Branch mentor", branch: "Marina", access: "supervisor" });
    expect(findAccount(invited, "branch@example.test")?.branch).toBe("Marina");
    expect(findAccount(revokeAccount(invited, "branch@example.test"), "branch@example.test")).toBeUndefined();
  });

  it("keeps student sign-up tied to the institution roster", () => {
    const accounts = seedAccounts();
    expect(signUpAccount(accounts, "unknown@example.test", "student", [])).toBeNull();
    expect(signUpAccount(accounts, "new@example.test", "student", ["new@example.test"])?.at(-1)?.role).toBe("student");
  });
});
