import { NextRequest, NextResponse } from "next/server";
import { adminClient } from "../../../lib/supabase";
import { caller, fail, isPlatformAdmin, type MembershipRecord } from "../../../lib/server";

export async function GET(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user) return fail("Sign in first.", 401);
    const db = adminClient();

    const reqInstitutionId = req.headers.get("x-institution-id") || req.nextUrl.searchParams.get("institutionId");

    // Atomically claim any eligible roster or intended owner placeholder matching user.email
    let rosterQuery = db.from("memberships")
      .select("id,institution_id,role,active,full_name,student_number,department,session,course,claim_status,invitation_status")
      .eq("email", user.email)
      .eq("active", true)
      .is("user_id", null);

    if (reqInstitutionId) {
      rosterQuery = rosterQuery.eq("institution_id", reqInstitutionId);
    }

    const { data: roster } = await rosterQuery.order("created_at", { ascending: false }).limit(1).maybeSingle();

    // Legacy student record missing full name cannot be claimed without school completing it
    const isLegacyStudentMissingName = roster && roster.role === "student" && (!roster.full_name || !roster.full_name.trim());

    if (roster && !isLegacyStudentMissingName) {
      const updatePayload: Record<string, unknown> = {
        user_id: user.id,
        claim_status: "claimed",
      };
      if (roster.role === "student") {
        updatePayload.invitation_status = "claimed";
      }

      const { data: claimed } = await db.from("memberships")
        .update(updatePayload)
        .eq("id", roster.id)
        .is("user_id", null)
        .select("id,institution_id,role,active,full_name,student_number,department,session,course,claim_status,invitation_status")
        .maybeSingle();

      if (claimed) {
        // If this was an institution admin claiming owner record, mark institution owner_claimed
        if (roster.role === "institution_admin") {
          await db.from("institutions")
            .update({
              owner_claimed: true,
              owner_claimed_at: new Date().toISOString(),
            })
            .eq("id", roster.institution_id)
            .eq("intended_owner_email", user.email)
            .eq("owner_claimed", false);
        }
        user.membership = claimed as MembershipRecord;
      }
    }

    // Retrieve all active memberships for the user
    const { data: allMemberships } = await db.from("memberships")
      .select("id,institution_id,role,active,full_name,student_number,department,session,course,claim_status,invitation_status")
      .eq("user_id", user.id)
      .eq("active", true);

    const memberships = (allMemberships ?? []) as MembershipRecord[];
    if (!user.membership && memberships.length > 0) {
      user.membership = (reqInstitutionId ? memberships.find((m) => m.institution_id === reqInstitutionId) : undefined) ?? memberships[0];
    }

    const { data: institution } = user.membership
      ? await db.from("institutions")
        .select("id,name,domain,status,access_expires_at,official_contact_email,intended_owner_email,intended_owner_name,owner_claimed,evidence_record")
        .eq("id", user.membership.institution_id)
        .maybeSingle()
      : { data: null };

    return NextResponse.json({
      email: user.email,
      membership: user.membership ? {
        id: user.membership.id,
        institution_id: user.membership.institution_id,
        role: user.membership.role,
        active: user.membership.active,
        full_name: user.membership.full_name ?? null,
        student_number: user.membership.student_number ?? null,
        department: user.membership.department ?? null,
        session: user.membership.session ?? null,
        course: user.membership.course ?? null,
        claim_status: user.membership.claim_status ?? "claimed",
        invitation_status: user.membership.invitation_status ?? "claimed",
      } : null,
      memberships: memberships.map((m) => ({
        id: m.id,
        institution_id: m.institution_id,
        role: m.role,
        active: m.active,
        full_name: m.full_name ?? null,
        student_number: m.student_number ?? null,
        department: m.department ?? null,
        session: m.session ?? null,
        course: m.course ?? null,
        claim_status: m.claim_status ?? "claimed",
        invitation_status: m.invitation_status ?? "claimed",
      })),
      institution: institution ?? null,
      platformAdmin: isPlatformAdmin(user.email),
    });
  } catch (error) {
    console.error("Session failed", error);
    return fail("Could not load the account.", 500);
  }
}
