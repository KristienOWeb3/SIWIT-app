import { NextRequest, NextResponse } from "next/server";
import { maybeOne, query } from "../../../lib/database";
import { LIMITS, limited } from "../../../lib/rate-limit";
import { ACCOUNT_ROLE_CONFLICT, caller, emailDomain, fail, hasOtherMembershipRole, isInstitutionalDomain } from "../../../lib/server";

export async function GET(req: NextRequest) {
  try {
    const user = await caller(req);
    if (user?.platformAdmin) {
      const institutions = await query(
        `select id, name, domain, applicant_email, status, access_expires_at,
                created_by_admin_email, intended_owner_email, intended_owner_name,
                official_contact_email, owner_claimed, owner_claimed_at, evidence_record, created_at
         from public.institutions order by created_at desc`,
      );
      return NextResponse.json({ institutions });
    }
    const institutions = await query(
      "select id, name, domain from public.institutions where status = 'approved' order by name",
    );
    return NextResponse.json({ institutions });
  } catch {
    return NextResponse.json({ institutions: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user) return fail("Verify your email first.", 401);
    if (user.roleConflict) return fail(ACCOUNT_ROLE_CONFLICT, 409);
    const body = await req.json();

    // 1. Platform Administrator creates an institution
    if (user.platformAdmin) {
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
      if (await hasOtherMembershipRole(intendedOwnerEmail, "institution_admin")) return fail(ACCOUNT_ROLE_CONFLICT, 409);

      let domain = String(body.domain ?? "").trim().toLowerCase();
      if (!domain) {
        domain = emailDomain(officialContactEmail) || emailDomain(intendedOwnerEmail);
      }
      if (!domain || !domain.includes(".")) {
        return fail("A valid institution domain is required.");
      }

      // Check duplicate name (case-insensitive)
      const existingName = await maybeOne("select id from public.institutions where name ilike $1 limit 1", [name]);
      if (existingName) {
        return fail(`An institution with name '${name}' already exists.`, 409);
      }

      // Check duplicate domain
      const existingDomain = await maybeOne("select id from public.institutions where domain ilike $1 limit 1", [domain]);
      if (existingDomain) {
        return fail(`An institution with domain '${domain}' already exists.`, 409);
      }

      const status = evidenceRecord ? "approved" : "pending";

      const institution = await maybeOne(
        `with institution as (
           insert into public.institutions (
             name, domain, applicant_email, created_by_admin_email, intended_owner_email,
             intended_owner_name, official_contact_email, evidence_record, status, owner_claimed
           ) values ($1, $2, $3, $4, $5, $6, $3, $7, $8, false)
           returning id, name, domain, status, created_by_admin_email, intended_owner_email,
                     intended_owner_name, official_contact_email, evidence_record, created_at
         ), owner as (
           insert into public.memberships
             (institution_id, email, role, full_name, claim_status, invitation_status, active)
           select id, $5, 'institution_admin', $6, 'eligible', 'sent', true from institution
         )
         select * from institution`,
        [name, domain, officialContactEmail, user.email, intendedOwnerEmail, intendedOwnerName, evidenceRecord, status],
      );

      return NextResponse.json({ institution }, { status: 201 });
    }

    // 2. Standard School Registration
    if (user.role && user.role !== "institution_admin") return fail(ACCOUNT_ROLE_CONFLICT, 409);
    if (user.memberships.length) return fail("This account already belongs to an institution.", 409);
    const tooMany = await limited(LIMITS.schoolRegistration, user.id);
    if (tooMany) return tooMany;
    const name = String(body.name ?? "").trim();
    if (name.length < 3 || name.length > 160) return fail("Enter the institution's full name.");
    const domain = emailDomain(user.email);
    if (!isInstitutionalDomain(domain)) return fail("Use an official institution email.", 403);

    const existingName = await maybeOne("select id from public.institutions where name ilike $1 limit 1", [name]);
    if (existingName) return fail("This institution name may already have an account.", 409);

    const existingDomain = await maybeOne("select id from public.institutions where domain ilike $1 limit 1", [domain]);
    if (existingDomain) return fail("This institution domain may already have an account.", 409);

    const institution = await maybeOne(
      `with institution as (
         insert into public.institutions (
           name, domain, applicant_email, intended_owner_email, official_contact_email,
           status, owner_claimed, owner_claimed_at
         ) values ($1, $2, $3, $3, $3, 'pending', true, now())
         returning id, name, domain, status
       ), owner as (
         insert into public.memberships
           (institution_id, user_id, email, role, claim_status, invitation_status, active)
         select id, $4, $3, 'institution_admin', 'claimed', 'claimed', true from institution
       )
       select * from institution`,
      [name, domain, user.email, user.id],
    );
    return NextResponse.json({ institution }, { status: 201 });
  } catch (error) {
    const code = (error as { code?: string } | null)?.code;
    if (code === "23P01") return fail(ACCOUNT_ROLE_CONFLICT, 409);
    if (code === "23505") return fail("This institution may already have an account.", 409);
    console.error("Institution request failed", error);
    return fail("Could not register the institution.", 500);
  }
}
