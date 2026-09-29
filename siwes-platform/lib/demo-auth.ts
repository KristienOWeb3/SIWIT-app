export type AccountRole = "student" | "supervisor" | "institution";
export type AccountAccess = "owner" | "manager" | "staff" | "supervisor" | "student";
export type DemoAccount = { email: string; role: AccountRole; name: string; access: AccountAccess; branch?: string; active: boolean };

const key = "siwapp-demo-accounts-v1";
const emailOf = (value: string) => value.trim().toLowerCase();

export function seedAccounts(): DemoAccount[] {
  return [
    { email: "amara@example.test", role: "student", name: "Amara Okafor", access: "student", active: true },
    { email: "school@example.test", role: "institution", name: "Institution owner", access: "owner", active: true },
    { email: "staff@example.test", role: "institution", name: "School staff", access: "staff", active: true },
    { email: "business@example.test", role: "supervisor", name: "Workplace owner", access: "owner", active: true },
    { email: "supervisor@example.test", role: "supervisor", name: "Branch supervisor", access: "supervisor", branch: "Enugu office", active: true },
  ];
}

export function findAccount(accounts: DemoAccount[], email: string) {
  return accounts.find((account) => account.email === emailOf(email) && account.active);
}

export function inviteAccount(accounts: DemoAccount[], input: Omit<DemoAccount, "active">): DemoAccount[] {
  const account = { ...input, email: emailOf(input.email), active: true };
  return [...accounts.filter((item) => item.email !== account.email), account];
}

export function revokeAccount(accounts: DemoAccount[], email: string): DemoAccount[] {
  return accounts.map((account) => account.email === emailOf(email) ? { ...account, active: false } : account);
}

export function signUpAccount(accounts: DemoAccount[], email: string, role: AccountRole, studentEmails: string[]): DemoAccount[] | null {
  const normalized = emailOf(email);
  if (role === "student" && !studentEmails.some((item) => emailOf(item) === normalized)) return null;
  if (role === "supervisor") return null; // Business owners invite named supervisors.
  if (accounts.some((item) => item.email === normalized)) return null;
  return inviteAccount(accounts, { email: normalized, role, name: role === "student" ? "Student" : "Institution owner", access: role === "student" ? "student" : "owner" });
}

export function loadAccounts(): DemoAccount[] {
  if (typeof window === "undefined") return seedAccounts();
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Array.isArray(stored)) return (stored as DemoAccount[]).map((account) => account.name === "Business owner" ? { ...account, name: "Workplace owner" } : account);
  } catch { /* Use seeded demo accounts if storage is unavailable. */ }
  return seedAccounts();
}

export function saveAccounts(accounts: DemoAccount[]) {
  try { localStorage.setItem(key, JSON.stringify(accounts)); } catch { /* Demo remains usable in memory. */ }
}

export function routeFor(account: DemoAccount) {
  return account.role === "supervisor" ? "/workplace" : `/${account.role}`;
}
