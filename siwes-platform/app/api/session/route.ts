import { NextRequest, NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase";
import { caller, fail, isPlatformAdmin } from "@/lib/server";

export async function GET(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user) return fail("Sign in first.", 401);
    const db = adminClient();
    if (!user.membership) {
      const { data: roster } = await db.from("memberships").select("id,institution_id,role,active")
        .eq("email", user.email).eq("active", true).is("user_id", null).maybeSingle();
      if (roster) {
        await db.from("memberships").update({ user_id: user.id }).eq("id", roster.id).is("user_id", null);
        user.membership = { institution_id: roster.institution_id, role: roster.role, active: true };
      }
    }
    const { data: institution } = user.membership
      ? await db.from("institutions").select("id,name,status,access_expires_at")
        .eq("id", user.membership.institution_id).single()
      : { data: null };
    return NextResponse.json({
      email: user.email, membership: user.membership ?? null,
      institution, platformAdmin: isPlatformAdmin(user.email),
    });
  } catch (error) {
    console.error("Session failed", error);
    return fail("Could not load the account.", 500);
  }
}
