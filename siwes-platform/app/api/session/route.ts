import { NextRequest, NextResponse } from "next/server";
import { maybeOne, query } from "../../../lib/database";
import { ACCOUNT_ROLE_CONFLICT, caller, fail, MEMBERSHIP_FIELDS, membershipEmailPattern, type MembershipRecord } from "../../../lib/server";

export async function GET(req: NextRequest) {
  try {
    const reqInstitutionId = req.headers.get("x-institution-id") || req.nextUrl.searchParams.get("institutionId");
    const user = await caller(req, reqInstitutionId);
    if (!user) return fail("Sign in first.", 401);
    if (user.roleConflict) return fail(ACCOUNT_ROLE_CONFLICT, 409);
    const memberships = [...user.memberships];
    let membership = user.membership;

    if (!user.platformAdmin && user.role && !membership) {
      const roster = await maybeOne<MembershipRecord>(
        `select ${MEMBERSHIP_FIELDS} from public.memberships
         where email ~* $1 and role = $2 and active and user_id is null
           and ($3::text is null or institution_id::text = $3)
         order by created_at desc limit 1`,
        [membershipEmailPattern(user.email), user.role, reqInstitutionId ?? null],
      );

      // Legacy student records need a name from the school before they can be claimed.
      if (roster && (roster.role !== "student" || roster.full_name?.trim())) {
        const claimed = await maybeOne<MembershipRecord>(
          `update public.memberships
           set user_id = $1, claim_status = 'claimed',
               invitation_status = case when role = 'student' then 'claimed' else invitation_status end
           where id = $2 and active and role = $3 and email ~* $4 and user_id is null
           returning ${MEMBERSHIP_FIELDS}`,
          [user.id, roster.id, user.role, membershipEmailPattern(user.email)],
        );

        // A concurrent session may have claimed the same row first.
        const resolved = claimed ?? await maybeOne<MembershipRecord>(
          `select ${MEMBERSHIP_FIELDS} from public.memberships
           where id = $1 and user_id = $2 and active and role = $3`,
          [roster.id, user.id, user.role],
        );
        if (resolved) {
          if (roster.role === "institution_admin") {
            await query(
              `update public.institutions set owner_claimed = true, owner_claimed_at = now()
               where id = $1 and intended_owner_email = $2 and not owner_claimed`,
              [roster.institution_id, user.email],
            );
          }
          membership = resolved;
          memberships.push(membership);
        }
      }
    }

    const institution = membership
      ? await maybeOne(
        `select id, name, domain, status, access_expires_at, official_contact_email,
                intended_owner_email, intended_owner_name, owner_claimed, evidence_record
         from public.institutions where id = $1`,
        [membership.institution_id],
      )
      : null;

    return NextResponse.json({
      email: user.email,
      membership: membership ? {
        id: membership.id,
        institution_id: membership.institution_id,
        role: membership.role,
        active: membership.active,
        full_name: membership.full_name ?? null,
        student_number: membership.student_number ?? null,
        department: membership.department ?? null,
        session: membership.session ?? null,
        course: membership.course ?? null,
        claim_status: membership.claim_status ?? "claimed",
        invitation_status: membership.invitation_status ?? "claimed",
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
      platformAdmin: user.platformAdmin,
    });
  } catch (error) {
    if ((error as { code?: string } | null)?.code === "23P01") return fail(ACCOUNT_ROLE_CONFLICT, 409);
    console.error("Session failed", error);
    return fail("Could not load the account.", 500);
  }
}
