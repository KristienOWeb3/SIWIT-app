import { NextRequest, NextResponse } from "next/server";
import { auth, clerkClient } from "@clerk/nextjs/server";
import { query } from "./database";

/** The signed-in person's primary email, only once Clerk has verified it with a code. */
async function verifiedEmail(userId: string): Promise<string | null> {
  const user = await (await clerkClient()).users.getUser(userId);
  const primary = user.emailAddresses.find((address) => address.id === user.primaryEmailAddressId);
  return primary?.verification?.status === "verified" ? primary.emailAddress : null;
}

export type Role = "student" | "institution_admin" | "supervisor" | "reviewer";
export const MEMBERSHIP_FIELDS = "id,institution_id,role,active,full_name,student_number,department,session,course,claim_status,invitation_status";
export const ACCOUNT_ROLE_CONFLICT = "This email already has a different account role. Use a separate email for a different role.";

export interface MembershipRecord {
  id: string;
  institution_id: string;
  role: Role | string;
  active: boolean;
  full_name?: string | null;
  student_number?: string | null;
  department?: string | null;
  session?: string | null;
  course?: string | null;
  claim_status?: string | null;
  invitation_status?: string | null;
}

export type Caller = {
  id: string;
  email: string;
  platformAdmin: boolean;
  roleConflict: boolean;
  role?: string;
  membership?: MembershipRecord;
  memberships: MembershipRecord[];
};

export function membershipEmailPattern(email: string): string {
  const escapedEmail = email.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return `^ *${escapedEmail} *$`;
}

export async function hasOtherMembershipRole(email: string, role: string): Promise<boolean> {
  if (isPlatformAdmin(email)) return true;
  const rows = await query(
    "select 1 from public.memberships where active and email ~* $1 and role <> $2 limit 1",
    [membershipEmailPattern(email), role],
  );
  return rows.length > 0;
}

export async function caller(req: NextRequest, targetInstitutionId = req.headers.get("x-institution-id")): Promise<Caller | null> {
  const { userId } = await auth();
  if (!userId) return null;
  const user = { id: userId, email: await verifiedEmail(userId) };
  if (!user.email) return null;

  const email = user.email.trim().toLowerCase();
  const reservedForPlatformAdmin = isPlatformAdmin(email);
  const [activeMemberships, emailRoles] = await Promise.all([
    query<MembershipRecord>(
      `select ${MEMBERSHIP_FIELDS} from public.memberships where user_id = $1 and active`,
      [user.id],
    ),
    query<{ role: string }>("select distinct role from public.memberships where active and email ~* $1", [
      membershipEmailPattern(email),
    ]),
  ]);
  const role = activeMemberships[0]?.role ?? emailRoles[0]?.role;
  const roleConflict = Boolean(role && (
    reservedForPlatformAdmin
    || activeMemberships.some((row) => row.role !== role)
    || emailRoles.some((row) => row.role !== role)
  ));
  const memberships = roleConflict ? [] : activeMemberships;
  const membership = targetInstitutionId
    ? memberships.find((row) => row.institution_id === targetInstitutionId)
    : memberships[0];

  return {
    id: user.id,
    email,
    platformAdmin: reservedForPlatformAdmin && !roleConflict,
    roleConflict,
    role,
    membership,
    memberships,
  };
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** True only when the signed-in person's verified email is on the platform admin list. */
export async function signedInPlatformAdmin(): Promise<boolean> {
  try {
    const { userId } = await auth();
    if (!userId) return false;
    return isPlatformAdmin(await verifiedEmail(userId));
  } catch {
    return false;
  }
}

export function isPlatformAdmin(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.toLowerCase().trim();
  // Only the addresses listed in PLATFORM_ADMIN_EMAILS are platform admins; there is no built-in default.
  const admins = (process.env.PLATFORM_ADMIN_EMAILS ?? "")
    .toLowerCase()
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  return admins.includes(normalized);
}

export function paid(institution?: { status?: string; access_expires_at?: string | null } | null): boolean {
  if (!institution || !institution.access_expires_at) return false;
  const expires = new Date(institution.access_expires_at).getTime();
  if (Number.isNaN(expires) || expires <= Date.now()) return false;
  if (institution.status && institution.status !== "approved") return false;
  return true;
}

export function emailDomain(email: string): string {
  return email.toLowerCase().trim().split("@")[1] ?? "";
}

export function isInstitutionalDomain(domain: string): boolean {
  const blocked = ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com"];
  return domain.includes(".") && !blocked.includes(domain.toLowerCase().trim());
}

export function imageReviewFlag(filename: string): string | null {
  return /^(grok_image_|chatgpt image |gemini_generated_image_)/i.test(filename)
    ? "filename_review" : null;
}

export const SCHOOL_CONTROLLED_FIELDS = [
  "full_name",
  "fullName",
  "student_number",
  "studentNumber",
  "matric_number",
  "matricNumber",
  "department",
  "session",
  "course",
] as const;

export const SCHOOL_CONTROLLED_MESSAGE =
  "School-controlled fields cannot be changed by student. Provided by your institution. Contact your school for corrections.";

export function hasSchoolControlledFields(data: Record<string, unknown>): boolean {
  return Object.keys(data).some((key) =>
    (SCHOOL_CONTROLLED_FIELDS as readonly string[]).includes(key)
  );
}

export function denySelfReview(actorEmail: string, studentEmail: string): boolean {
  return actorEmail.toLowerCase().trim() === studentEmail.toLowerCase().trim();
}
