import { NextRequest, NextResponse } from "next/server";
import { adminClient } from "./supabase";

export type Role = "student" | "institution_admin" | "supervisor" | "reviewer";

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
  membership?: MembershipRecord;
  memberships?: MembershipRecord[];
};

export async function caller(req: NextRequest): Promise<Caller | null> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const db = adminClient();
  const { data: userResult, error } = await db.auth.getUser(token);
  const user = userResult?.user;
  if (error || !user?.email) return null;

  const targetInstitutionId = req.headers.get("x-institution-id");
  const { data: memberships } = await db.from("memberships")
    .select("id,institution_id,role,active,full_name,student_number,department,session,course,claim_status,invitation_status")
    .eq("user_id", user.id).eq("active", true);

  const activeMemberships = (memberships ?? []) as MembershipRecord[];
  let activeMembership = activeMemberships[0];
  if (targetInstitutionId) {
    const found = activeMemberships.find((m) => m.institution_id === targetInstitutionId);
    if (found) activeMembership = found;
  }

  return {
    id: user.id,
    email: user.email.toLowerCase(),
    membership: activeMembership ?? undefined,
    memberships: activeMemberships,
  };
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function isPlatformAdmin(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.toLowerCase().trim();
  const admins = (process.env.PLATFORM_ADMIN_EMAILS ?? "admin@siwit.test")
    .toLowerCase()
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  return admins.includes(normalized) || normalized === "admin@siwit.test";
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
