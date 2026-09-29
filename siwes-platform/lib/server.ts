import { NextRequest, NextResponse } from "next/server";
import { adminClient } from "./supabase";

export type Role = "student" | "institution_admin" | "supervisor";
export type Caller = {
  id: string;
  email: string;
  membership?: { institution_id: string; role: Role; active: boolean };
};

export async function caller(req: NextRequest): Promise<Caller | null> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const db = adminClient();
  const { data: userResult, error } = await db.auth.getUser(token);
  const user = userResult.user;
  if (error || !user?.email) return null;
  const { data: membership } = await db.from("memberships")
    .select("institution_id,role,active").eq("user_id", user.id).eq("active", true).maybeSingle();
  return { id: user.id, email: user.email.toLowerCase(), membership: membership ?? undefined };
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function isPlatformAdmin(email: string) {
  return (process.env.PLATFORM_ADMIN_EMAILS ?? "").toLowerCase().split(",")
    .map((x) => x.trim()).filter(Boolean).includes(email.toLowerCase());
}

export function paid(institution: { status: string; access_expires_at: string | null }) {
  return institution.status === "approved" &&
    !!institution.access_expires_at &&
    new Date(institution.access_expires_at).getTime() > Date.now();
}

export function emailDomain(email: string) {
  return email.toLowerCase().trim().split("@")[1] ?? "";
}

export function isInstitutionalDomain(domain: string) {
  const blocked = ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com"];
  return domain.includes(".") && !blocked.includes(domain);
}

export function imageReviewFlag(filename: string) {
  return /^(grok_image_|chatgpt image |gemini_generated_image_)/i.test(filename)
    ? "filename_review" : null;
}
