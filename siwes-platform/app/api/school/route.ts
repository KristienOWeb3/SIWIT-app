import { NextRequest, NextResponse } from "next/server";
import { maybeOne, query } from "../../../lib/database";
import { recordAudit } from "../../../lib/audit";
import { LIMITS, limited } from "../../../lib/rate-limit";
import { ACCOUNT_ROLE_CONFLICT, caller, fail, isPlatformAdmin, type Caller } from "../../../lib/server";
import { buildWeeks, lagosToday, type PilotEntry, type PilotSignoff } from "../../../lib/pilot";
import {
  parseRosterCsv,
  studentStatus,
  summarizeWeeks,
  validateRosterStudent,
  type RosterRowError,
  type RosterStudent,
} from "../../../lib/roster";
import { atRisk, cohorts, reportCsv } from "../../../lib/reports";

/**
 * Schools run their own cohort (build order Stage 2).
 *
 * A school's SIWES coordinator (institution_admin) adds students and sees every
 * student's weeks, read-only. The platform admin approves or rejects each school
 * that registers itself. A pilot school needs approval, not a payment, to use this.
 */

type Institution = { id: string; name: string; domain: string; status: string };

type StudentRow = {
  id: string;
  email: string;
  full_name: string | null;
  student_number: string | null;
  department: string | null;
  session: string | null;
  course: string | null;
  claim_status: string;
  active: boolean;
};

type PlacementRow = {
  id: string;
  student_membership_id: string;
  start_date: string;
  end_date: string;
  supervisor_name: string | null;
  supervisor_email: string | null;
  workplace_name: string;
  workplace_address: string;
  employer_name?: string | null;
  employer_cac?: string | null;
};

function errorCode(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
}

function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function schoolStaff(user: Caller, roles: string[]) {
  const membership = user.membership;
  return membership && membership.active && roles.includes(membership.role) ? membership : null;
}

function schoolOf(id: string) {
  return maybeOne<Institution>("select id, name, domain, status from public.institutions where id = $1", [id]);
}

async function overview(institution: Institution) {
  const today = lagosToday();
  const [students, placements] = await Promise.all([
    query<StudentRow>(`
      select id, email, full_name, student_number, department, session, course, claim_status, active
      from public.memberships
      where institution_id = $1 and role = 'student'
      order by active desc, full_name nulls last, email
    `, [institution.id]),
    query<PlacementRow>(`
      select p.id, p.student_membership_id, p.start_date::text, p.end_date::text,
             p.supervisor_name, p.supervisor_email, w.name as workplace_name, w.address as workplace_address,
             employer.name as employer_name, employer.cac_number as employer_cac
      from public.placements p
      join public.workplaces w on w.id = p.workplace_id
      -- The employer counts as verified when a business SIWIT checked lists this supervisor's email.
      left join lateral (
        select b.name, b.cac_number
        from public.business_supervisors bs
        join public.businesses b on b.id = bs.business_id and b.status = 'verified'
        where bs.email = lower(btrim(p.supervisor_email))
        order by b.reviewed_at desc nulls last
        limit 1
      ) employer on true
      where p.institution_id = $1 order by p.start_date desc
    `, [institution.id]),
  ]);
  const placementIds = placements.map((p) => p.id);
  const [entries, signoffs] = placementIds.length ? await Promise.all([
    query<PilotEntry & { placement_id: string }>(`
      select id, placement_id, entry_date::text, description, status, reviewer_note
      from public.entries where placement_id = any($1::uuid[]) order by entry_date
    `, [placementIds]),
    query<PilotSignoff & { placement_id: string }>(`
      select placement_id, week_start::text, decision, remark, signer_name, signed_at::text
      from public.weekly_signoffs where placement_id = any($1::uuid[]) order by week_start
    `, [placementIds]),
  ]) : [[], []];

  const withWeeks = placements.map((placement) => {
    const weeks = buildWeeks(
      placement,
      entries.filter((e) => e.placement_id === placement.id),
      signoffs.filter((s) => s.placement_id === placement.id),
      today,
    );
    return { ...placement, weeks, summary: summarizeWeeks(weeks, today) };
  });

  const roster = students.map((student) => {
    const own = withWeeks.filter((p) => p.student_membership_id === student.id);
    return { ...student, status: studentStatus(student, own), placements: own };
  });
  const counts = {
    students: roster.filter((s) => s.status !== "inactive").length,
    signedIn: roster.filter((s) => s.claim_status === "claimed" && s.active).length,
    withSupervisor: roster.filter((s) => s.placements.length > 0).length,
    needsAttention: roster.filter((s) => s.status === "needs_attention").length,
  };
  return { today, institution, counts, students: roster };
}

type ImportPlan = { toAdd: RosterStudent[]; skipped: { email: string; reason: string }[]; errors: RosterRowError[] };

/** Works out which parsed rows can be added, without writing anything. */
async function planImport(institutionId: string, students: RosterStudent[], errors: RosterRowError[]): Promise<ImportPlan> {
  const emails = students.map((s) => s.email);
  const [onRoster, otherRoles, matricTaken] = emails.length ? await Promise.all([
    query<{ email: string }>(`
      select lower(btrim(email)) as email from public.memberships
      where institution_id = $1 and lower(btrim(email)) = any($2::text[])
    `, [institutionId, emails]),
    query<{ email: string }>(`
      select distinct lower(btrim(email)) as email from public.memberships
      where active and role <> 'student' and lower(btrim(email)) = any($1::text[])
    `, [emails]),
    query<{ key: string }>(`
      select session || '|' || upper(student_number) as key from public.memberships
      where institution_id = $1 and role = 'student' and active and upper(student_number) = any($2::text[])
    `, [institutionId, students.map((s) => s.matricNumber)]),
  ]) : [[], [], []];
  const already = new Set(onRoster.map((r) => r.email));
  const conflicts = new Set(otherRoles.map((r) => r.email));
  const matric = new Set(matricTaken.map((r) => r.key));
  const plan: ImportPlan = { toAdd: [], skipped: [], errors: [...errors] };
  for (const student of students) {
    if (already.has(student.email)) plan.skipped.push({ email: student.email, reason: "Already on your roster." });
    else if (conflicts.has(student.email) || isPlatformAdmin(student.email)) {
      plan.skipped.push({ email: student.email, reason: "This email is already used for a different role on SIWIT." });
    } else if (matric.has(`${student.session}|${student.matricNumber}`)) {
      plan.skipped.push({ email: student.email, reason: `Matric number ${student.matricNumber} is already on your roster for ${student.session}.` });
    } else plan.toAdd.push(student);
  }
  return plan;
}

async function insertStudents(institutionId: string, students: RosterStudent[]) {
  if (!students.length) return [];
  return query<{ id: string; email: string }>(`
    insert into public.memberships
      (institution_id, email, role, full_name, student_number, department, session, course,
       claim_status, invitation_status, active)
    select $1, s.email, 'student', s.full_name, s.student_number, s.department, s.session, s.course,
           'eligible', 'not_sent', true
    from unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[])
      as s(email, full_name, student_number, department, session, course)
    on conflict (institution_id, email) do nothing
    returning id, email
  `, [
    institutionId,
    students.map((s) => s.email),
    students.map((s) => s.fullName),
    students.map((s) => s.matricNumber),
    students.map((s) => s.department),
    students.map((s) => s.session),
    students.map((s) => s.course),
  ]);
}

export async function GET(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user) return fail("Sign in first.", 401);
    if (user.roleConflict) return fail(ACCOUNT_ROLE_CONFLICT, 409);
    const view = req.nextUrl.searchParams.get("view");

    if (view === "admin") {
      if (!user.platformAdmin) return fail("Platform administrator only.", 403);
      const schools = await query(`
        select i.id, i.name, i.domain, i.applicant_email, i.status, i.created_at::text,
               (select count(*)::int from public.memberships m
                where m.institution_id = i.id and m.role = 'student' and m.active) as students
        from public.institutions i
        order by (i.status = 'pending') desc, i.created_at desc
      `);
      return NextResponse.json({ schools });
    }

    if (view === "overview") {
      const membership = schoolStaff(user, ["institution_admin", "reviewer"]);
      if (!membership) return fail("School staff access only.", 403);
      const institution = await schoolOf(membership.institution_id);
      if (!institution) return fail("School not found.", 404);
      if (institution.status !== "approved") {
        return NextResponse.json({ institution, today: lagosToday(), counts: null, students: [] });
      }
      return NextResponse.json(await overview(institution));
    }

    if (view === "report") {
      const membership = schoolStaff(user, ["institution_admin", "reviewer"]);
      if (!membership) return fail("School staff access only.", 403);
      const institution = await schoolOf(membership.institution_id);
      if (!institution) return fail("School not found.", 404);
      if (institution.status !== "approved") return fail("Your school isn't approved on SIWIT yet.", 403);
      const { today, students } = await overview(institution);
      if (req.nextUrl.searchParams.get("format") === "csv") {
        await recordAudit({
          actorUserId: user.id, actorEmail: user.email, institutionId: institution.id,
          action: "report.downloaded", targetType: "institution", targetId: institution.id,
          details: { students: students.length },
        });
        const slug = institution.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "school";
        return new NextResponse(reportCsv(students, today), {
          headers: {
            "content-type": "text/csv; charset=utf-8",
            "content-disposition": `attachment; filename="siwit-${slug}-report-${today}.csv"`,
            "cache-control": "no-store",
          },
        });
      }
      return NextResponse.json({
        today,
        institution: { name: institution.name },
        cohorts: cohorts(students, today),
        atRisk: atRisk(students, today).map(({ student, reasons }) => ({
          id: student.id, full_name: student.full_name, email: student.email,
          student_number: student.student_number, department: student.department, reasons,
        })),
      });
    }

    return fail("Unknown view.");
  } catch (error) {
    console.error("School GET failed", errorCode(error));
    return fail("Could not load your school. Please try again.", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user) return fail("Sign in first.", 401);
    if (user.roleConflict) return fail(ACCOUNT_ROLE_CONFLICT, 409);
    const body = await req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body || typeof body !== "object") return fail("Send a JSON body.");

    if (body.action === "approveSchool" || body.action === "rejectSchool") {
      if (!user.platformAdmin) return fail("Platform administrator only.", 403);
      if (!isUuid(body.institutionId)) return fail("Choose a school.");
      const status = body.action === "approveSchool" ? "approved" : "rejected";
      const changed = await maybeOne<{ id: string; name: string }>(`
        update public.institutions set status = $2 where id = $1 and status = 'pending' returning id, name
      `, [body.institutionId, status]);
      if (!changed) return fail("That school isn't waiting for a decision.", 409);
      await recordAudit({
        actorUserId: user.id, actorEmail: user.email, institutionId: changed.id,
        action: status === "approved" ? "school.approved" : "school.rejected",
        targetType: "institution", targetId: changed.id, details: { name: changed.name },
      });
      return NextResponse.json({ ok: true, status });
    }

    const membership = schoolStaff(user, ["institution_admin"]);
    if (!membership) return fail("Only your school's SIWES coordinator can change the roster.", 403);
    const institution = await schoolOf(membership.institution_id);
    if (institution?.status !== "approved") return fail("Your school isn't approved on SIWIT yet.", 403);
    const tooMany = await limited(LIMITS.rosterChange, user.id);
    if (tooMany) return tooMany;

    if (body.action === "addStudent") {
      const checked = validateRosterStudent(body);
      if ("error" in checked) return fail(checked.error);
      const plan = await planImport(institution.id, [checked.student], []);
      if (plan.skipped.length) return fail(plan.skipped[0].reason, 409);
      const [created] = await insertStudents(institution.id, plan.toAdd);
      if (!created) return fail("This email is already on your roster.", 409);
      await recordAudit({
        actorUserId: user.id, actorEmail: user.email, institutionId: institution.id,
        action: "roster.student_added", targetType: "membership", targetId: created.id,
        details: { email: created.email },
      });
      return NextResponse.json({ ok: true, id: created.id }, { status: 201 });
    }

    if (body.action === "importRoster") {
      const parsed = parseRosterCsv(String(body.csv ?? ""), String(body.defaultSession ?? "").trim());
      if ("error" in parsed) return fail(parsed.error);
      const plan = await planImport(institution.id, parsed.students, parsed.errors);
      const summary = {
        errors: plan.errors,
        skipped: plan.skipped,
        ready: plan.toAdd.length,
      };
      if (body.dryRun === true) return NextResponse.json({ ...summary, added: 0 });
      const created = await insertStudents(institution.id, plan.toAdd);
      if (created.length) {
        await recordAudit({
          actorUserId: user.id, actorEmail: user.email, institutionId: institution.id,
          action: "roster.imported", targetType: "institution", targetId: institution.id,
          details: { added: created.length, skipped: plan.skipped.length, errors: plan.errors.length },
        });
      }
      return NextResponse.json({ ...summary, added: created.length });
    }

    if (body.action === "removeStudent") {
      if (!isUuid(body.studentId)) return fail("Choose a student.");
      // Only records nobody has claimed yet, so a mistyped email can be fixed.
      // A student who has signed in keeps their logbook; ask SIWIT to correct them.
      const removed = await maybeOne<{ id: string; email: string }>(`
        delete from public.memberships
        where id = $1 and institution_id = $2 and role = 'student'
          and user_id is null and claim_status <> 'claimed'
        returning id, email
      `, [body.studentId, institution.id]);
      if (!removed) return fail("Only students who haven't signed in yet can be removed. Contact SIWIT to correct a student who has.", 409);
      await recordAudit({
        actorUserId: user.id, actorEmail: user.email, institutionId: institution.id,
        action: "roster.student_removed", targetType: "membership", targetId: removed.id,
        details: { email: removed.email },
      });
      return NextResponse.json({ ok: true });
    }

    return fail("Unknown action.");
  } catch (error) {
    if (errorCode(error) === "23P01") return fail(ACCOUNT_ROLE_CONFLICT, 409);
    console.error("School POST failed", errorCode(error));
    return fail("Something went wrong. Please try again.", 500);
  }
}
