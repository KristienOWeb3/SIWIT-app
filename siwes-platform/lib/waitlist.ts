/**
 * Waitlist for schools and businesses.
 *
 * The waitlist is deliberately short: it captures who is interested and how to
 * reach them. The placement desk follows up, verifies the organisation, and
 * collects the full onboarding details (CAC number, branch addresses, map pins,
 * supervisors, official email domain) during assisted onboarding.
 *
 * A "both" submission (for example a university-owned business) is stored as
 * two separate entries that share one submission id.
 */

export type WaitlistKind = "school" | "business";
export type WaitlistChoice = WaitlistKind | "both";
export type WaitlistStatus = "pending" | "contacted" | "onboarding" | "onboarded" | "declined";

export const NIGERIAN_STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno",
  "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT Abuja", "Gombe",
  "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos",
  "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto",
  "Taraba", "Yobe", "Zamfara",
] as const;

export const INSTITUTION_TYPES = {
  university: "University",
  polytechnic: "Polytechnic",
  college_of_education: "College of Education",
  monotechnic: "Monotechnic or specialised college",
  other: "Other",
} as const;
export type InstitutionType = keyof typeof INSTITUTION_TYPES;

export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

export interface WaitlistContact {
  name: string;
  role: string;
  email: string;
  phone: string;
}

export interface SchoolDetails {
  name: string;
  institutionType: InstitutionType;
  state: string;
  city: string;
  studentsPerCohort: number;
  siwesStartMonth: string;
}

export interface BusinessDetails {
  name: string;
  industry: string;
  state: string;
  city: string;
  headOfficeAddress: string;
  branchCount: number;
  studentCapacity: number;
}

/** One stored waitlist entry, the shape the API writes and the admin view reads. */
export interface WaitlistEntry {
  id: string;
  submissionId: string;
  kind: WaitlistKind;
  status: WaitlistStatus;
  organisationName: string;
  state: string;
  city: string;
  contact: WaitlistContact;
  /** True when the email is not a free webmail address. The desk still verifies it. */
  officialEmailDomain: boolean;
  details: SchoolDetails | BusinessDetails;
  notes: string;
  createdAt: string;
}

export type WaitlistInput = {
  choice?: unknown;
  contact?: Record<string, unknown>;
  school?: Record<string, unknown>;
  business?: Record<string, unknown>;
  notes?: unknown;
  consent?: unknown;
  /** Honeypot. Real people leave it empty; it is hidden from them. */
  website?: unknown;
};

export type FieldErrors = Record<string, string>;

export type WaitlistValidation =
  | { ok: true; choice: WaitlistChoice; contact: WaitlistContact; school?: SchoolDetails; business?: BusinessDetails; notes: string }
  | { ok: false; errors: FieldErrors; spam?: boolean };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const FREE_MAIL = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "yahoo.co.uk", "ymail.com", "outlook.com",
  "hotmail.com", "live.com", "icloud.com", "aol.com", "proton.me", "protonmail.com",
]);

function text(value: unknown, max: number): string {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function wholeNumber(value: unknown): number | null {
  const raw = String(value ?? "").replace(/[,\s]/g, "");
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return Number.isSafeInteger(n) ? n : null;
}

/**
 * Normalises a phone number to international form. Nigerian local numbers
 * (080..., 070..., 090..., 081..., 091...) become +234...; other countries must be
 * entered with their + code.
 */
export function normalisePhone(value: unknown): string | null {
  const raw = String(value ?? "").replace(/[\s\-().]/g, "");
  if (/^0[789][01]\d{8}$/.test(raw)) return `+234${raw.slice(1)}`;
  if (/^234[789][01]\d{8}$/.test(raw)) return `+${raw}`;
  if (/^\+234[789][01]\d{8}$/.test(raw)) return raw;
  if (/^\+(?!234)[1-9]\d{7,14}$/.test(raw)) return raw;
  return null;
}

export function isOfficialEmailDomain(email: string): boolean {
  const domain = email.toLowerCase().split("@")[1] ?? "";
  return domain.includes(".") && !FREE_MAIL.has(domain);
}

function validState(value: string): boolean {
  return (NIGERIAN_STATES as readonly string[]).includes(value);
}

export function validateWaitlist(input: WaitlistInput): WaitlistValidation {
  if (text(input.website, 200)) return { ok: false, errors: {}, spam: true };

  const errors: FieldErrors = {};
  const choice = input.choice;
  if (choice !== "school" && choice !== "business" && choice !== "both") {
    return { ok: false, errors: { choice: "Choose school, business, or both." } };
  }

  const c = input.contact ?? {};
  const contact: WaitlistContact = {
    name: text(c.name, 120),
    role: text(c.role, 120),
    email: text(c.email, 200).toLowerCase(),
    phone: "",
  };
  if (contact.name.length < 2) errors["contact.name"] = "Enter your full name.";
  if (contact.role.length < 2) errors["contact.role"] = "Enter your role, for example SIWES coordinator or owner.";
  if (!EMAIL.test(contact.email)) errors["contact.email"] = "Enter a valid email address.";
  const phone = normalisePhone(c.phone);
  if (!phone) errors["contact.phone"] = "Enter a phone number we can call or WhatsApp, for example 0803 123 4567.";
  else contact.phone = phone;

  let school: SchoolDetails | undefined;
  if (choice === "school" || choice === "both") {
    const s = input.school ?? {};
    const institutionType = text(s.institutionType, 40) as InstitutionType;
    const students = wholeNumber(s.studentsPerCohort);
    school = {
      name: text(s.name, 160),
      institutionType,
      state: text(s.state, 40),
      city: text(s.city, 80),
      studentsPerCohort: students ?? 0,
      siwesStartMonth: text(s.siwesStartMonth, 20),
    };
    if (school.name.length < 3) errors["school.name"] = "Enter the institution's full name.";
    if (!(institutionType in INSTITUTION_TYPES)) errors["school.institutionType"] = "Choose the type of institution.";
    if (!validState(school.state)) errors["school.state"] = "Choose the state.";
    if (school.city.length < 2) errors["school.city"] = "Enter the city or town.";
    if (students === null || students < 1 || students > 100000) {
      errors["school.studentsPerCohort"] = "Enter roughly how many students go on SIWES each year.";
    }
    if (!(MONTHS as readonly string[]).includes(school.siwesStartMonth)) {
      errors["school.siwesStartMonth"] = "Choose the month SIWES usually starts.";
    }
  }

  let business: BusinessDetails | undefined;
  if (choice === "business" || choice === "both") {
    const b = input.business ?? {};
    const branches = wholeNumber(b.branchCount);
    const capacity = wholeNumber(b.studentCapacity);
    business = {
      name: text(b.name, 160),
      industry: text(b.industry, 120),
      state: text(b.state, 40),
      city: text(b.city, 80),
      headOfficeAddress: text(b.headOfficeAddress, 300),
      branchCount: branches ?? 0,
      studentCapacity: capacity ?? 0,
    };
    if (business.name.length < 2) errors["business.name"] = "Enter the business name.";
    if (business.industry.length < 2) errors["business.industry"] = "Enter what the business does.";
    if (!validState(business.state)) errors["business.state"] = "Choose the state of the head office.";
    if (business.city.length < 2) errors["business.city"] = "Enter the city or town.";
    if (business.headOfficeAddress && business.headOfficeAddress.length < 8) {
      errors["business.headOfficeAddress"] = "Enter the full address, or leave it for the desk to collect.";
    }
    if (branches === null || branches < 1 || branches > 5000) {
      errors["business.branchCount"] = "Enter how many locations you have, including the head office.";
    }
    if (capacity === null || capacity < 1 || capacity > 10000) {
      errors["business.studentCapacity"] = "Enter roughly how many students you could take at once.";
    }
  }

  if (input.consent !== true) {
    errors.consent = "Agree to be contacted so the desk can follow up.";
  }

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, choice, contact, school, business, notes: text(input.notes, 1000) };
}

/** Builds the entries to store for one valid submission (two for "both"). */
export function buildWaitlistEntries(
  valid: Extract<WaitlistValidation, { ok: true }>,
  submissionId: string,
  makeId: () => string,
  now: Date = new Date(),
): WaitlistEntry[] {
  const official = isOfficialEmailDomain(valid.contact.email);
  const base = {
    submissionId,
    status: "pending" as const,
    contact: valid.contact,
    officialEmailDomain: official,
    notes: valid.notes,
    createdAt: now.toISOString(),
  };
  const entries: WaitlistEntry[] = [];
  if (valid.school) {
    entries.push({
      ...base, id: makeId(), kind: "school", organisationName: valid.school.name,
      state: valid.school.state, city: valid.school.city, details: valid.school,
    });
  }
  if (valid.business) {
    entries.push({
      ...base, id: makeId(), kind: "business", organisationName: valid.business.name,
      state: valid.business.state, city: valid.business.city, details: valid.business,
    });
  }
  return entries;
}

/** Row shape for public.waitlist_applications. */
export function toWaitlistRow(entry: WaitlistEntry) {
  return {
    id: entry.id,
    submission_id: entry.submissionId,
    kind: entry.kind,
    status: entry.status,
    organisation_name: entry.organisationName,
    state: entry.state,
    city: entry.city,
    contact_name: entry.contact.name,
    contact_role: entry.contact.role,
    contact_email: entry.contact.email,
    contact_phone: entry.contact.phone,
    official_email_domain: entry.officialEmailDomain,
    details: entry.details,
    notes: entry.notes || null,
    created_at: entry.createdAt,
  };
}

export type WaitlistRow = ReturnType<typeof toWaitlistRow>;

export function fromWaitlistRow(row: WaitlistRow): WaitlistEntry {
  return {
    id: row.id,
    submissionId: row.submission_id,
    kind: row.kind,
    status: row.status,
    organisationName: row.organisation_name,
    state: row.state,
    city: row.city,
    contact: { name: row.contact_name, role: row.contact_role, email: row.contact_email, phone: row.contact_phone },
    officialEmailDomain: row.official_email_domain,
    details: row.details,
    notes: row.notes ?? "",
    createdAt: row.created_at,
  };
}

/* ---------- Demo storage (no Supabase configured) ---------- */

export const DEMO_WAITLIST_KEY = "siwit-waitlist-demo";

export function loadDemoWaitlist(): WaitlistEntry[] {
  try {
    const raw = window.localStorage.getItem(DEMO_WAITLIST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDemoWaitlist(entries: WaitlistEntry[]): boolean {
  try {
    window.localStorage.setItem(DEMO_WAITLIST_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

/** Same rule as the database's unique index: one entry per kind, organisation and email. */
export function isDuplicateEntry(existing: WaitlistEntry[], entry: WaitlistEntry): boolean {
  return existing.some((e) =>
    e.kind === entry.kind
    && e.organisationName.toLowerCase() === entry.organisationName.toLowerCase()
    && e.contact.email === entry.contact.email);
}
