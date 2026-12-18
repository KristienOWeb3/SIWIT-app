/**
 * Employers (build order Stage 5): a business registers with its CAC number,
 * address and the sites where students work, names the supervisors at each
 * site, and SIWIT's placement desk checks it by hand before it shows as verified.
 * Automatic CAC checks (for example through Prembly) can replace the hand check later.
 */

export const BUSINESS_STATUS_LABEL = {
  pending: "Waiting for SIWIT to check",
  verified: "Verified by SIWIT",
  rejected: "Not verified",
} as const;

export type BusinessStatus = keyof typeof BUSINESS_STATUS_LABEL;

/** Most sites a business can list; plenty for a pilot, and keeps one form from flooding the table. */
export const MAX_SITES = 20;
export const MAX_SUPERVISORS = 100;

const CAC_PATTERN = /^(RC|BN|IT|LP|LLP)(\d{1,8})$/;

/**
 * Normalises a CAC registration number to its letters and digits, e.g.
 * "rc 1234567" → "RC1234567". Null when it isn't in a shape CAC issues.
 */
export function normalizeCac(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const compact = value.toUpperCase().replace(/[\s./-]/g, "");
  const match = CAC_PATTERN.exec(compact);
  if (!match) return null;
  return `${match[1]}${match[2]}`;
}

/** "RC1234567" → "RC 1234567", as it appears on CAC certificates. */
export function formatCac(cac: string): string {
  const match = CAC_PATTERN.exec(cac);
  return match ? `${match[1]} ${match[2]}` : cac;
}

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function cleanEmail(value: unknown): string | null {
  const email = String(value ?? "").trim().toLowerCase();
  return EMAIL.test(email) && email.length <= 254 ? email : null;
}

export function cleanText(value: unknown, max: number): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max + 1);
}

export type SiteInput = { name: string; address: string };
export type BusinessInput = { name: string; cacNumber: string; address: string; phone: string; sites: SiteInput[] };
export type Checked<T> = { ok: true; value: T } | { ok: false; message: string };

export function checkSite(value: unknown): Checked<SiteInput> {
  const raw = (value ?? {}) as Record<string, unknown>;
  const name = cleanText(raw.name, 120);
  const address = cleanText(raw.address, 300);
  if (name.length < 2 || name.length > 120) return { ok: false, message: "Give each site a name, such as “Head office” or “Onitsha branch”." };
  if (address.length < 8 || address.length > 300) return { ok: false, message: `Enter the full street address for ${name}.` };
  return { ok: true, value: { name, address } };
}

/** Checks a business registration form. Doesn't decide whether the CAC number is real; the placement desk does. */
export function checkBusiness(value: unknown): Checked<BusinessInput> {
  const raw = (value ?? {}) as Record<string, unknown>;
  const name = cleanText(raw.name, 160);
  if (name.length < 2 || name.length > 160) return { ok: false, message: "Enter the business name as it appears on the CAC certificate." };
  const cacNumber = normalizeCac(raw.cacNumber);
  if (!cacNumber) return { ok: false, message: "Enter the CAC registration number, such as RC 1234567 or BN 3456789." };
  const address = cleanText(raw.address, 300);
  if (address.length < 8 || address.length > 300) return { ok: false, message: "Enter the registered business address." };
  const phone = cleanText(raw.phone, 20);
  if (!/^\+?[0-9 ]{7,20}$/.test(phone)) return { ok: false, message: "Enter a phone number SIWIT can call to check the business." };
  const siteList = Array.isArray(raw.sites) ? raw.sites : [];
  if (siteList.length === 0) return { ok: false, message: "Add at least one site where students will work." };
  if (siteList.length > MAX_SITES) return { ok: false, message: `List up to ${MAX_SITES} sites for now. Contact SIWIT if you need more.` };
  const sites: SiteInput[] = [];
  for (const site of siteList) {
    const checked = checkSite(site);
    if (!checked.ok) return checked;
    if (sites.some((other) => other.name.toLowerCase() === checked.value.name.toLowerCase())) {
      return { ok: false, message: `Two sites are both called “${checked.value.name}”. Give each a different name.` };
    }
    sites.push(checked.value);
  }
  return { ok: true, value: { name, cacNumber, address, phone, sites } };
}
