import { NextRequest, NextResponse } from "next/server";
import { maybeOne, query } from "../../../lib/database";
import { ACCOUNT_ROLE_CONFLICT, caller, fail, type Caller } from "../../../lib/server";
import { recordAudit } from "../../../lib/audit";
import { LIMITS, limited } from "../../../lib/rate-limit";
import { checkSignature } from "../../../lib/signature";
import {
  buildWeeks,
  canSignWeek,
  CODE_LIFETIME_HOURS,
  ENTRY_MAX,
  ENTRY_MIN,
  entryDateProblem,
  generateSupervisionCode,
  hashSupervisionCode,
  isDate,
  lagosToday,
  normalizeSupervisionCode,
  REMARK_MAX,
  validateCodeTerms,
  type PilotEntry,
  type PilotSignoff,
} from "../../../lib/pilot";

/**
 * Live pilot journey: one real student and one real workplace supervisor.
 * Every rule is checked here, on the server, against the signed-in person's verified email.
 */

type PlacementRow = {
  id: string;
  institution_id: string;
  start_date: string;
  end_date: string;
  supervisor_name: string | null;
  supervisor_email: string | null;
  workplace_name: string;
  workplace_address: string;
};

const PLACEMENT_COLUMNS = `
  p.id, p.institution_id, p.start_date::text, p.end_date::text, p.supervisor_name, p.supervisor_email,
  w.name as workplace_name, w.address as workplace_address`;

const CODE_UNAVAILABLE = "That code isn't valid for the email you signed in with, or it has expired. Ask the student for a new code.";

function errorCode(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function studentMembership(user: Caller) {
  const membership = user.membership;
  return membership && membership.role === "student" && membership.active ? membership : null;
}

async function weeksFor(placement: PlacementRow, today: string) {
  const [entries, signoffs] = await Promise.all([
    query<PilotEntry>(`
      select id, entry_date::text, description, status, reviewer_note
      from public.entries where placement_id = $1 order by entry_date
    `, [placement.id]),
    query<PilotSignoff>(`
      select week_start::text, decision, remark, signer_name, signed_at::text, signature_id
      from public.weekly_signoffs where placement_id = $1 order by week_start
    `, [placement.id]),
  ]);
  return buildWeeks(placement, entries, signoffs, today);
}

export async function GET(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user) return fail("Sign in first.", 401);
    if (user.roleConflict) return fail(ACCOUNT_ROLE_CONFLICT, 409);
    const today = lagosToday();
    const view = req.nextUrl.searchParams.get("view");

    if (view === "student") {
      const membership = studentMembership(user);
      if (!membership) return fail("Student access required.", 403);
      const [placements, pendingCode] = await Promise.all([
        query<PlacementRow>(`
          select ${PLACEMENT_COLUMNS}
          from public.placements p join public.workplaces w on w.id = p.workplace_id
          where p.student_membership_id = $1 order by p.start_date desc
        `, [membership.id]),
        maybeOne<{ supervisor_email: string; supervisor_name: string; workplace_name: string; expires_at: string }>(`
          select supervisor_email, supervisor_name, workplace_name, expires_at::text
          from public.supervision_codes
          where student_membership_id = $1 and status = 'issued' and expires_at > now()
          order by issued_at desc limit 1
        `, [membership.id]),
      ]);
      const withWeeks = await Promise.all(placements.map(async (placement) => ({
        ...placement, weeks: await weeksFor(placement, today),
      })));
      return NextResponse.json({
        today,
        student: { full_name: membership.full_name ?? null, department: membership.department ?? null },
        pendingCode,
        placements: withWeeks,
      });
    }

    if (view === "supervisor") {
      const placements = await query<PlacementRow & { student_name: string | null; department: string | null; institution_name: string }>(`
        select ${PLACEMENT_COLUMNS}, m.full_name as student_name, m.department, i.name as institution_name
        from public.placements p
        join public.workplaces w on w.id = p.workplace_id
        join public.memberships m on m.id = p.student_membership_id
        join public.institutions i on i.id = p.institution_id
        where p.supervisor_user_id = $1 order by p.start_date desc
      `, [user.id]);
      const [withWeeks, saved] = await Promise.all([
        Promise.all(placements.map(async (placement) => ({ ...placement, weeks: await weeksFor(placement, today) }))),
        maybeOne<{ id: string }>("select id from public.signatures where user_id = $1 order by created_at desc limit 1", [user.id]),
      ]);
      return NextResponse.json({ today, placements: withWeeks, savedSignature: !!saved });
    }

    if (view === "print") {
      const placementId = req.nextUrl.searchParams.get("placement");
      if (!isUuid(placementId)) return fail("Choose a logbook to print.");
      const placement = await maybeOne<PlacementRow & {
        student_membership_id: string; supervisor_user_id: string | null;
        student_name: string | null; department: string | null; student_number: string | null; course: string | null; session: string | null;
        institution_name: string; institution_status: string;
      }>(`
        select ${PLACEMENT_COLUMNS}, p.student_membership_id, p.supervisor_user_id,
               m.full_name as student_name, m.department, m.student_number, m.course, m.session,
               i.name as institution_name, i.status as institution_status
        from public.placements p
        join public.workplaces w on w.id = p.workplace_id
        join public.memberships m on m.id = p.student_membership_id
        join public.institutions i on i.id = p.institution_id
        where p.id = $1
      `, [placementId]);
      const ownStudent = !!placement && user.memberships.some((member) =>
        member.id === placement.student_membership_id && member.role === "student" && member.active);
      const supervisor = !!placement && placement.supervisor_user_id === user.id;
      const schoolStaff = !!placement && placement.institution_status === "approved" && user.memberships.some((member) =>
        member.institution_id === placement.institution_id && member.active && ["institution_admin", "reviewer"].includes(member.role));
      if (!placement || !(ownStudent || supervisor || schoolStaff || user.platformAdmin)) {
        return fail("You can't open this logbook.", 404);
      }
      const weeks = await weeksFor(placement, today);
      const ids = [...new Set(weeks.map((week) => week.signoff?.signature_id).filter((id): id is string => !!id))];
      const images = ids.length === 0 ? [] : await query<{ id: string; image: string }>(
        "select id, image from public.signatures where id = any($1::uuid[])", [ids]);
      const { student_membership_id: _student, supervisor_user_id: _supervisor, institution_status: _status, ...shown } = placement;
      return NextResponse.json({
        today,
        printedAt: new Date().toISOString(),
        placement: { ...shown, weeks },
        signatures: Object.fromEntries(images.map(({ id, image }) => [id, image])),
      });
    }

    return fail("Unknown view.");
  } catch (error) {
    console.error("Pilot GET failed", errorCode(error));
    return fail("Could not load your logbook. Please try again.", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user) return fail("Sign in first.", 401);
    if (user.roleConflict) return fail(ACCOUNT_ROLE_CONFLICT, 409);
    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") return fail("Send a JSON body.");
    const today = lagosToday();

    if (body.action === "issueCode") {
      const membership = studentMembership(user);
      if (!membership) return fail("Student access required.", 403);
      const tooMany = await limited(LIMITS.issueCode, user.id);
      if (tooMany) return tooMany;
      const institution = await maybeOne<{ status: string }>(
        "select status from public.institutions where id = $1", [membership.institution_id],
      );
      if (institution?.status !== "approved") return fail("Your school isn't active on SIWIT yet.", 403);
      const checked = validateCodeTerms(body, user.email);
      if ("error" in checked) return fail(checked.error);
      const { terms } = checked;
      const overlap = await query(`
        select 1 from public.placements
        where student_membership_id = $1 and start_date <= $3 and end_date >= $2 limit 1
      `, [membership.id, terms.periodStart, terms.periodEnd]);
      if (overlap.length) return fail("You already have a placement during those dates.", 409);

      // One live code at a time, so an old code shared by mistake stops working.
      await query(`
        update public.supervision_codes set status = 'revoked'
        where student_membership_id = $1 and status = 'issued'
      `, [membership.id]);
      const code = generateSupervisionCode();
      const created = await maybeOne<{ expires_at: string }>(`
        insert into public.supervision_codes
          (institution_id, student_membership_id, code_hash, supervisor_email, supervisor_name,
           workplace_name, workplace_address, period_start, period_end, expires_at)
        values ($1, $2, $3, $4, $5, $6, $7, $8, $9, now() + make_interval(hours => $10))
        returning expires_at::text
      `, [
        membership.institution_id, membership.id, await hashSupervisionCode(code), terms.supervisorEmail,
        terms.supervisorName, terms.workplaceName, terms.workplaceAddress, terms.periodStart, terms.periodEnd,
        CODE_LIFETIME_HOURS,
      ]);
      await recordAudit({
        actorUserId: user.id, actorEmail: user.email, institutionId: membership.institution_id,
        action: "supervision_code.issued", targetType: "membership", targetId: membership.id,
        details: { supervisor_email: terms.supervisorEmail },
      });
      // The plain code is returned once and never stored.
      return NextResponse.json({ code, expires_at: created?.expires_at, supervisor_email: terms.supervisorEmail }, { status: 201 });
    }

    if (body.action === "previewCode" || body.action === "acceptCode") {
      if (user.role === "student" || user.membership?.role === "student") {
        return fail("Student accounts can't supervise. Sign in with your work email instead.", 403);
      }
      // Counted before the code is checked, so wrong guesses use up tries too.
      const tooMany = await limited(LIMITS.supervisionCode, user.id);
      if (tooMany) return tooMany;
      const code = normalizeSupervisionCode(body.code);
      if (!code) return fail("Enter the 8-character code the student gave you.");
      const hash = await hashSupervisionCode(code);

      if (body.action === "previewCode") {
        const preview = await maybeOne<Record<string, string | null>>(`
          select c.supervisor_name, c.workplace_name, c.workplace_address,
                 c.period_start::text, c.period_end::text, c.expires_at::text,
                 m.full_name as student_name, m.department, i.name as institution_name
          from public.supervision_codes c
          join public.memberships m on m.id = c.student_membership_id
          join public.institutions i on i.id = c.institution_id
          where c.code_hash = $1 and c.status = 'issued' and c.expires_at > now() and c.supervisor_email = $2
        `, [hash, user.email]);
        if (!preview) return fail(CODE_UNAVAILABLE, 404);
        return NextResponse.json({ preview });
      }

      const signerName = String(body.fullName ?? "").trim().slice(0, 120);
      if (signerName.length < 2) return fail("Enter your full name as it should appear on sign-offs.");
      if (body.confirm !== true) return fail("Confirm that you supervise this student.");
      try {
        const accepted = await maybeOne<{ id: string; institution_id: string }>(`
          with code as (
            update public.supervision_codes c
            set status = 'accepted', accepted_by = $2, accepted_at = now()
            where c.code_hash = $1 and c.status = 'issued' and c.expires_at > now() and c.supervisor_email = $3
              and not exists (
                select 1 from public.placements p
                where p.student_membership_id = c.student_membership_id
                  and p.start_date <= c.period_end and p.end_date >= c.period_start)
            returning c.id, c.institution_id, c.student_membership_id, c.supervisor_email,
                      c.workplace_name, c.workplace_address, c.period_start, c.period_end
          ), workplace as (
            insert into public.workplaces (institution_id, name, address)
            select institution_id, workplace_name, workplace_address from code
            returning id
          )
          insert into public.placements
            (institution_id, student_membership_id, workplace_id, supervisor_name, supervisor_user_id,
             supervisor_email, supervision_code_id, start_date, end_date)
          select code.institution_id, code.student_membership_id, workplace.id, $4, $2,
                 code.supervisor_email, code.id, code.period_start, code.period_end
          from code, workplace
          returning id, institution_id
        `, [hash, user.id, user.email, signerName]);
        if (accepted) {
          await recordAudit({
            actorUserId: user.id, actorEmail: user.email, institutionId: accepted.institution_id,
            action: "supervision_code.accepted", targetType: "placement", targetId: accepted.id,
            details: { signer_name: signerName },
          });
          return NextResponse.json({ placementId: accepted.id }, { status: 201 });
        }
      } catch (error) {
        console.error("Supervision code accept failed", errorCode(error));
      }
      return fail(CODE_UNAVAILABLE, 409);
    }

    if (body.action === "addEntry") {
      const membership = studentMembership(user);
      if (!membership) return fail("Student access required.", 403);
      const tooMany = await limited(LIMITS.logbookWrite, user.id);
      if (tooMany) return tooMany;
      if (!isUuid(body.placementId)) return fail("Choose your placement.");
      const placement = await maybeOne<{ id: string; start_date: string; end_date: string }>(`
        select id, start_date::text, end_date::text from public.placements
        where id = $1 and student_membership_id = $2
      `, [body.placementId, membership.id]);
      if (!placement) return fail("Placement not found.", 404);
      const signed = await query<{ week_start: string }>(`
        select week_start::text from public.weekly_signoffs where placement_id = $1 and decision = 'approved'
      `, [placement.id]);
      const problem = entryDateProblem(body.entryDate, placement, today, signed.map((row) => row.week_start));
      if (problem) return fail(problem);
      const description = String(body.description ?? "").trim();
      if (description.length < ENTRY_MIN || description.length > ENTRY_MAX) {
        return fail(`Describe the work in ${ENTRY_MIN} to ${ENTRY_MAX} characters.`);
      }
      // Writing the same day again replaces that day's entry, unless it was already approved.
      const saved = await maybeOne<{ id: string }>(`
        insert into public.entries (placement_id, student_membership_id, entry_date, description)
        values ($1, $2, $3, $4)
        on conflict (placement_id, entry_date) do update
          set description = excluded.description, status = 'submitted',
              reviewer_note = null, reviewed_by = null, reviewed_at = null
          where public.entries.status <> 'approved'
        returning id
      `, [placement.id, membership.id, body.entryDate, description]);
      if (!saved) return fail("That day's entry is already approved and can't be changed.", 409);
      return NextResponse.json({ id: saved.id }, { status: 201 });
    }

    if (body.action === "signWeek") {
      const tooMany = await limited(LIMITS.logbookWrite, user.id);
      if (tooMany) return tooMany;
      if (!isUuid(body.placementId) || !isDate(body.weekStart)) return fail("Choose a week to sign.");
      const decision = body.decision;
      if (decision !== "approved" && decision !== "returned") return fail("Choose sign or return.");
      const remark = String(body.remark ?? "").trim();
      if (remark.length > REMARK_MAX) return fail(`Keep your remark under ${REMARK_MAX} characters.`);
      if (decision === "returned" && remark.length < 3) return fail("Tell the student what to fix.");
      const placement = await maybeOne<PlacementRow>(`
        select ${PLACEMENT_COLUMNS}
        from public.placements p join public.workplaces w on w.id = p.workplace_id
        where p.id = $1 and p.supervisor_user_id = $2
      `, [body.placementId, user.id]);
      if (!placement) return fail("You don't supervise this placement.", 403);
      const week = (await weeksFor(placement, today)).find((candidate) => candidate.start === body.weekStart);
      const problem = canSignWeek(week, today);
      if (problem || !week) return fail(problem ?? "That week is not part of this placement.", 409);

      // Signing needs a drawn signature: a new one, or the last one this supervisor saved.
      let signatureId: string | null = null;
      if (decision === "approved") {
        if (body.useSavedSignature === true) {
          const saved = await maybeOne<{ id: string }>(
            "select id from public.signatures where user_id = $1 order by created_at desc limit 1", [user.id]);
          if (!saved) return fail("You haven't saved a signature yet. Draw your signature to sign the week.");
          signatureId = saved.id;
        } else {
          const signature = checkSignature(body.signature);
          if (!signature.ok) return fail(signature.message);
          const stored = await maybeOne<{ id: string }>(
            "insert into public.signatures (user_id, image) values ($1, $2) returning id", [user.id, signature.image]);
          if (!stored) return fail("Could not save your signature. Please try again.", 500);
          signatureId = stored.id;
        }
      }

      const signed = await maybeOne<{ week_start: string }>(`
        with signoff as (
          insert into public.weekly_signoffs (placement_id, week_start, decision, remark, signer_user_id, signer_name, signature_id)
          values ($1, $2, $3, $4, $5, $6, $7)
          on conflict (placement_id, week_start) do update
            set decision = excluded.decision, remark = excluded.remark,
                signer_user_id = excluded.signer_user_id, signer_name = excluded.signer_name,
                signature_id = excluded.signature_id, signed_at = now()
            where public.weekly_signoffs.decision <> 'approved'
          returning week_start
        ), reviewed as (
          update public.entries e
          set status = case when $3 = 'approved' then 'approved' else 'needs_changes' end,
              reviewer_note = nullif($4, ''), reviewed_by = $5, reviewed_at = now()
          from signoff
          where e.placement_id = $1 and e.entry_date between signoff.week_start and signoff.week_start + 6
          returning e.id
        )
        select week_start::text from signoff
      `, [placement.id, week.start, decision, remark, user.id, placement.supervisor_name ?? user.email, signatureId]);
      if (!signed) return fail("This week is already signed.", 409);
      await recordAudit({
        actorUserId: user.id, actorEmail: user.email, institutionId: placement.institution_id,
        action: decision === "approved" ? "week.signed" : "week.returned",
        targetType: "placement", targetId: placement.id,
        details: { week_start: week.start, remark },
      });
      return NextResponse.json({ ok: true });
    }

    return fail("Unknown action.");
  } catch (error) {
    console.error("Pilot POST failed", errorCode(error));
    return fail("Something went wrong. Please try again.", 500);
  }
}
