import { NextRequest, NextResponse } from "next/server";
import { maybeOne, query } from "../../../lib/database";
import { recordAudit } from "../../../lib/audit";
import { LIMITS, limited } from "../../../lib/rate-limit";
import { ACCOUNT_ROLE_CONFLICT, caller, fail, type Caller } from "../../../lib/server";
import { MAX_SITES, MAX_SUPERVISORS, checkBusiness, checkSite, cleanEmail, cleanText } from "../../../lib/business";

/**
 * Employers (build order Stage 5). Any signed-in account that isn't a student
 * can register one business; the SIWIT placement desk (platform admin) checks
 * the CAC number and address by hand and marks it verified or not.
 */

type Business = {
  id: string; name: string; cac_number: string; address: string; phone: string; owner_email: string;
  status: "pending" | "verified" | "rejected"; review_note: string; reviewed_at: string | null; created_at: string;
};

const BUSINESS_COLUMNS = "id, name, cac_number, address, phone, owner_email, status, review_note, reviewed_at::text, created_at::text";

function errorCode(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
}

function constraintOf(error: unknown) {
  return typeof error === "object" && error !== null && "constraint" in error ? String(error.constraint) : "";
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function ownBusiness(user: Caller) {
  return maybeOne<Business>(`select ${BUSINESS_COLUMNS} from public.businesses where owner_user_id = $1`, [user.id]);
}

async function details(businessId: string) {
  const [sites, supervisors] = await Promise.all([
    query<{ id: string; name: string; address: string }>(
      "select id, name, address from public.business_sites where business_id = $1 order by created_at, name", [businessId]),
    query<{ id: string; site_id: string; email: string; full_name: string }>(
      "select id, site_id, email, full_name from public.business_supervisors where business_id = $1 order by full_name", [businessId]),
  ]);
  return { sites, supervisors };
}

export async function GET(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user) return fail("Sign in first.", 401);
    if (user.roleConflict) return fail(ACCOUNT_ROLE_CONFLICT, 409);
    const view = req.nextUrl.searchParams.get("view");

    if (view === "mine") {
      const business = await ownBusiness(user);
      if (!business) return NextResponse.json({ business: null, sites: [], supervisors: [] });
      return NextResponse.json({ business, ...(await details(business.id)) });
    }

    if (view === "admin") {
      if (!user.platformAdmin) return fail("Only the SIWIT placement desk can review businesses.", 403);
      const businesses = await query<Business & { sites: number; supervisors: number }>(`
        select b.id, b.name, b.cac_number, b.address, b.phone, b.owner_email, b.status, b.review_note,
               b.reviewed_at::text, b.created_at::text,
               (select count(*)::int from public.business_sites s where s.business_id = b.id) as sites,
               (select count(*)::int from public.business_supervisors v where v.business_id = b.id) as supervisors
        from public.businesses b
        order by (b.status = 'pending') desc, b.created_at desc
      `);
      const ids = businesses.map((business) => business.id);
      const sites = ids.length === 0 ? [] : await query<{ business_id: string; name: string; address: string }>(
        "select business_id, name, address from public.business_sites where business_id = any($1::uuid[]) order by created_at", [ids]);
      return NextResponse.json({
        businesses: businesses.map((business) => ({ ...business, siteList: sites.filter((site) => site.business_id === business.id) })),
      });
    }

    return fail("Unknown view.");
  } catch (error) {
    console.error("Business GET failed", errorCode(error));
    return fail("Could not load businesses. Please try again.", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user) return fail("Sign in first.", 401);
    if (user.roleConflict) return fail(ACCOUNT_ROLE_CONFLICT, 409);
    const body = await req.json().catch(() => ({})) as Record<string, unknown>;

    if (body.action === "verifyBusiness" || body.action === "rejectBusiness") {
      if (!user.platformAdmin) return fail("Only the SIWIT placement desk can review businesses.", 403);
      if (!isUuid(body.businessId)) return fail("Choose a business.");
      const status = body.action === "verifyBusiness" ? "verified" : "rejected";
      const note = cleanText(body.note, 1000);
      if (note.length > 1000) return fail("Keep the note under 1,000 characters.");
      if (status === "rejected" && note.length < 3) return fail("Say why, so the business knows what to send.");
      const changed = await maybeOne<{ id: string; name: string; cac_number: string }>(`
        update public.businesses
        set status = $2, review_note = $3, reviewed_by = $4, reviewed_at = now()
        where id = $1 and status <> $2
        returning id, name, cac_number
      `, [body.businessId, status, note, user.id]);
      if (!changed) return fail(`That business is already ${status}, or doesn't exist.`, 409);
      await recordAudit({
        actorUserId: user.id, actorEmail: user.email,
        action: status === "verified" ? "business.verified" : "business.rejected",
        targetType: "business", targetId: changed.id, details: { name: changed.name, cac_number: changed.cac_number, note },
      });
      return NextResponse.json({ ok: true, status });
    }

    if (body.action === "register") {
      if (user.platformAdmin) return fail("The placement desk account can't own a business. Sign in with the business's own email.", 403);
      if (user.memberships.some((membership) => membership.role === "student")) {
        return fail("Student accounts can't register a business. Ask the business owner to register with their own email.", 403);
      }
      const tooMany = await limited(LIMITS.businessRegistration, user.id);
      if (tooMany) return tooMany;
      const checked = checkBusiness(body);
      if (!checked.ok) return fail(checked.message);
      const form = checked.value;
      if (await ownBusiness(user)) return fail("This account already has a business on SIWIT.", 409);
      try {
        const created = await maybeOne<{ id: string }>(`
          with business as (
            insert into public.businesses (name, cac_number, address, phone, owner_user_id, owner_email)
            values ($1, $2, $3, $4, $5, $6)
            returning id
          ), sites as (
            insert into public.business_sites (business_id, name, address)
            select business.id, site.name, site.address
            from business, jsonb_to_recordset($7::jsonb) as site(name text, address text)
            returning id
          )
          -- Postgres always runs data-changing parts of a WITH, even when unused here.
          select id from business
        `, [form.name, form.cacNumber, form.address, form.phone, user.id, user.email, JSON.stringify(form.sites)]);
        if (!created) return fail("Could not register the business. Please try again.", 500);
        await recordAudit({
          actorUserId: user.id, actorEmail: user.email, action: "business.registered",
          targetType: "business", targetId: created.id, details: { name: form.name, cac_number: form.cacNumber, sites: form.sites.length },
        });
        return NextResponse.json({ id: created.id }, { status: 201 });
      } catch (error) {
        if (errorCode(error) === "23505") {
          return constraintOf(error).includes("cac")
            ? fail("A business with that CAC number is already on SIWIT. If it's yours, contact SIWIT.", 409)
            : fail("This account already has a business on SIWIT.", 409);
        }
        throw error;
      }
    }

    // Everything below changes the owner's own business.
    const business = await ownBusiness(user);
    if (!business) return fail("Register your business first.", 404);
    if (business.status === "rejected") return fail("SIWIT couldn't verify this business. Contact SIWIT before making changes.", 403);
    const tooMany = await limited(LIMITS.businessChange, user.id);
    if (tooMany) return tooMany;

    if (body.action === "addSite") {
      const checked = checkSite(body);
      if (!checked.ok) return fail(checked.message);
      try {
        const site = await maybeOne<{ id: string }>(`
          insert into public.business_sites (business_id, name, address)
          select $1, $2, $3
          where (select count(*) from public.business_sites where business_id = $1) < $4
          returning id
        `, [business.id, checked.value.name, checked.value.address, MAX_SITES]);
        if (!site) return fail(`You can list up to ${MAX_SITES} sites for now. Contact SIWIT if you need more.`, 409);
        await recordAudit({
          actorUserId: user.id, actorEmail: user.email, action: "business.site_added",
          targetType: "business", targetId: business.id, details: checked.value,
        });
        return NextResponse.json({ id: site.id }, { status: 201 });
      } catch (error) {
        if (errorCode(error) === "23505") return fail(`You already have a site called “${checked.value.name}”.`, 409);
        throw error;
      }
    }

    if (body.action === "addSupervisor") {
      if (!isUuid(body.siteId)) return fail("Choose the site this supervisor works at.");
      const email = cleanEmail(body.email);
      if (!email) return fail("Enter the supervisor's work email.");
      const fullName = cleanText(body.fullName, 120);
      if (fullName.length < 2 || fullName.length > 120) return fail("Enter the supervisor's full name.");
      try {
        const added = await maybeOne<{ id: string }>(`
          insert into public.business_supervisors (business_id, site_id, email, full_name)
          select $1, s.id, $3, $4
          from public.business_sites s
          where s.id = $2 and s.business_id = $1
            and (select count(*) from public.business_supervisors where business_id = $1) < $5
          returning id
        `, [business.id, body.siteId, email, fullName, MAX_SUPERVISORS]);
        if (!added) return fail(`That site isn't part of your business, or you already have ${MAX_SUPERVISORS} supervisors.`, 409);
        await recordAudit({
          actorUserId: user.id, actorEmail: user.email, action: "business.supervisor_added",
          targetType: "business", targetId: business.id, details: { email, full_name: fullName, site_id: body.siteId },
        });
        return NextResponse.json({ id: added.id }, { status: 201 });
      } catch (error) {
        if (errorCode(error) === "23505") return fail(`${email} is already one of your supervisors.`, 409);
        throw error;
      }
    }

    if (body.action === "removeSupervisor") {
      if (!isUuid(body.supervisorId)) return fail("Choose a supervisor to remove.");
      const removed = await maybeOne<{ email: string }>(
        "delete from public.business_supervisors where id = $1 and business_id = $2 returning email", [body.supervisorId, business.id]);
      if (!removed) return fail("That supervisor isn't on your list.", 404);
      await recordAudit({
        actorUserId: user.id, actorEmail: user.email, action: "business.supervisor_removed",
        targetType: "business", targetId: business.id, details: { email: removed.email },
      });
      return NextResponse.json({ ok: true });
    }

    return fail("Unknown action.");
  } catch (error) {
    console.error("Business POST failed", errorCode(error));
    return fail("Something went wrong. Please try again.", 500);
  }
}
