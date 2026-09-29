import { NextRequest, NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase";
import { caller, emailDomain, fail, isInstitutionalDomain } from "@/lib/server";

export async function GET() {
  try {
    const { data, error } = await adminClient().from("institutions")
      .select("id,name,domain").eq("status", "approved").order("name");
    if (error) throw error;
    return NextResponse.json({ institutions: data });
  } catch {
    return NextResponse.json({ institutions: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user) return fail("Verify your email first.", 401);
    if (user.membership) return fail("This account already belongs to an institution.", 409);
    const name = String((await req.json()).name ?? "").trim();
    if (name.length < 3 || name.length > 160) return fail("Enter the institution's full name.");
    const domain = emailDomain(user.email);
    if (!isInstitutionalDomain(domain)) return fail("Use an official institution email.", 403);
    const db = adminClient();
    const { data: institution, error } = await db.from("institutions")
      .insert({ name, domain, applicant_email: user.email })
      .select("id,name,status").single();
    if (error || !institution) return fail("This institution may already have an account.", 409);
    const membership = await db.from("memberships").insert({
      institution_id: institution.id, user_id: user.id, email: user.email,
      role: "institution_admin",
    });
    if (membership.error) {
      await db.from("institutions").delete().eq("id", institution.id);
      throw membership.error;
    }
    return NextResponse.json({ institution }, { status: 201 });
  } catch (error) {
    console.error("Institution request failed", error);
    return fail("Could not register the institution.", 500);
  }
}
