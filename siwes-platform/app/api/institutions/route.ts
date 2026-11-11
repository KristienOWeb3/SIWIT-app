import { NextRequest, NextResponse } from "next/server";
import { adminClient } from "../../../lib/supabase";
import { caller, emailDomain, fail, isInstitutionalDomain, isPlatformAdmin } from "../../../lib/server";

export async function GET(req: NextRequest) {
  try {
    const user = await caller(req);
    const db = adminClient();
    if (user && isPlatformAdmin(user.email)) {
      const { data, error } = await db.from("institutions")
        .select("id,name,domain,applicant_email,status,access_expires_at,created_by_admin_email,intended_owner_email,intended_owner_name,official_contact_email,owner_claimed,owner_claimed_at,evidence_record,created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return NextResponse.json({ institutions: data ?? [] });
    }
    const { data, error } = await db.from("institutions")
      .select("id,name,domain").eq("status", "approved").order("name");
    if (error) throw error;
    return NextResponse.json({ institutions: data ?? [] });
  } catch {
    return NextResponse.json({ institutions: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user) return fail("Verify your email first.", 401);
    const body = await req.json();
    const db = adminClient();

    // 1. Platform Administrator creates an institution
    if (isPlatformAdmin(user.email)) {
      const name = String(body.name ?? "").trim();
      if (name.length < 3 || name.length > 160) {
        return fail("Enter the institution's full name (3-160 characters).");
      }
      const officialContactEmail = String(body.officialContactEmail ?? "").trim().toLowerCase();
      const intendedOwnerEmail = String(body.intendedOwnerEmail ?? "").trim().toLowerCase();
      const intendedOwnerName = String(body.intendedOwnerName ?? "").trim();
      const evidenceRecord = body.evidenceRecord ? String(body.evidenceRecord).trim() : null;

      const emailRegex = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
      if (!emailRegex.test(officialContactEmail)) {
        return fail("Enter a valid official contact email.");
      }
      if (!emailRegex.test(intendedOwnerEmail)) {
        return fail("Enter a valid intended owner email.");
      }
      if (!intendedOwnerName) {
        return fail("Enter the intended administrator's full name.");
      }

      let domain = String(body.domain ?? "").trim().toLowerCase();
      if (!domain) {
        domain = emailDomain(officialContactEmail) || emailDomain(intendedOwnerEmail);
      }
      if (!domain || !domain.includes(".")) {
        return fail("A valid institution domain is required.");
      }

      // Check duplicate name (case-insensitive)
      const { data: existingName } = await db.from("institutions")
        .select("id,name").ilike("name", name).maybeSingle();
      if (existingName) {
        return fail(`An institution with name '${name}' already exists.`, 409);
      }

      // Check duplicate domain
      const { data: existingDomain } = await db.from("institutions")
        .select("id,domain").ilike("domain", domain).maybeSingle();
      if (existingDomain) {
        return fail(`An institution with domain '${domain}' already exists.`, 409);
      }

      const status = evidenceRecord ? "approved" : "pending";

      const { data: institution, error: instError } = await db.from("institutions")
        .insert({
          name,
          domain,
          applicant_email: officialContactEmail,
          created_by_admin_email: user.email,
          intended_owner_email: intendedOwnerEmail,
          intended_owner_name: intendedOwnerName,
          official_contact_email: officialContactEmail,
          evidence_record: evidenceRecord,
          status,
          owner_claimed: false,
        })
        .select("id,name,domain,status,created_by_admin_email,intended_owner_email,intended_owner_name,official_contact_email,evidence_record,created_at")
        .single();

      if (instError || !institution) {
        console.error("Institution creation failed", instError);
        return fail("Could not create institution. It may already exist.", 409);
      }

      // Create placeholder membership for intended owner
      const { error: memError } = await db.from("memberships").insert({
        institution_id: institution.id,
        user_id: null,
        email: intendedOwnerEmail,
        role: "institution_admin",
        full_name: intendedOwnerName,
        claim_status: "eligible",
        invitation_status: "sent",
        active: true,
      });

      if (memError) {
        await db.from("institutions").delete().eq("id", institution.id);
        console.error("Owner placeholder membership failed", memError);
        return fail("Could not register intended owner placeholder.", 500);
      }

      return NextResponse.json({ institution }, { status: 201 });
    }

    // 2. Standard School Registration
    if (user.membership) return fail("This account already belongs to an institution.", 409);
    const name = String(body.name ?? "").trim();
    if (name.length < 3 || name.length > 160) return fail("Enter the institution's full name.");
    const domain = emailDomain(user.email);
    if (!isInstitutionalDomain(domain)) return fail("Use an official institution email.", 403);

    const { data: existingName } = await db.from("institutions")
      .select("id").ilike("name", name).maybeSingle();
    if (existingName) return fail("This institution name may already have an account.", 409);

    const { data: existingDomain } = await db.from("institutions")
      .select("id").ilike("domain", domain).maybeSingle();
    if (existingDomain) return fail("This institution domain may already have an account.", 409);

    const { data: institution, error } = await db.from("institutions")
      .insert({
        name,
        domain,
        applicant_email: user.email,
        intended_owner_email: user.email,
        official_contact_email: user.email,
        status: "pending",
        owner_claimed: true,
        owner_claimed_at: new Date().toISOString(),
      })
      .select("id,name,domain,status").single();
    if (error || !institution) return fail("This institution may already have an account.", 409);

    const membership = await db.from("memberships").insert({
      institution_id: institution.id,
      user_id: user.id,
      email: user.email,
      role: "institution_admin",
      claim_status: "claimed",
      invitation_status: "claimed",
      active: true,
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
