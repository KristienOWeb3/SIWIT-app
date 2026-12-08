import { NextRequest, NextResponse } from "next/server";
import { maybeOne, query } from "../../../lib/database";
import { ACCOUNT_ROLE_CONFLICT, caller, denySelfReview, fail, hasOtherMembershipRole, hasSchoolControlledFields, paid, SCHOOL_CONTROLLED_MESSAGE } from "../../../lib/server";
import { recordServerTeamPayment } from "../../../lib/billing";

function distanceKm(a: number, b: number, c: number, d: number) {
  const radians = Math.PI / 180;
  const lat = (c - a) * radians;
  const lon = (d - b) * radians;
  const h = Math.sin(lat / 2) ** 2 +
    Math.cos(a * radians) * Math.cos(c * radians) * Math.sin(lon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

type InstitutionAccess = { status: string; access_expires_at: string | null };

function institutionAccess(id: string) {
  return maybeOne<InstitutionAccess>(
    "select status, access_expires_at::text from public.institutions where id = $1", [id],
  );
}

async function uniqueMembershipId(userId: string, institutionId: string) {
  const memberships = await query<{ id: string }>(
    "select id from public.memberships where user_id = $1 and institution_id = $2 limit 2",
    [userId, institutionId],
  );
  return memberships.length === 1 ? memberships[0].id : null;
}

function errorCode(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
}

async function findByRequestId<T extends Record<string, unknown>>(sql: string, values: readonly unknown[]) {
  try {
    return await maybeOne<T>(sql, values);
  } catch (error) {
    if (errorCode(error) === "22P02") return null;
    throw error;
  }
}

export async function GET(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user) return fail("Sign in first.", 401);
    if (user.roleConflict) return fail(ACCOUNT_ROLE_CONFLICT, 409);
    const view = req.nextUrl.searchParams.get("view");

    if (view === "admin") {
      if (!user.platformAdmin) return fail("Platform administrator only.", 403);
      const institutions = await query(`
        select id, name, domain, applicant_email, status, access_expires_at, created_by_admin_email,
               intended_owner_email, intended_owner_name, official_contact_email, owner_claimed,
               owner_claimed_at, evidence_record, created_at
        from public.institutions order by created_at desc
      `);
      return NextResponse.json({ institutions });
    }

    const membership = user.membership;
    if (!membership) return fail("No institution membership found.", 403);
    const id = membership.institution_id;

    if (view === "workplaces") {
      const workplaces = await query<{ latitude: number | null; longitude: number | null }>(`
        select id, name, address, latitude, longitude, google_place_id, website, verified_at
        from public.workplaces where institution_id = $1 and verified_at is not null order by name
      `, [id]);
      const lat = Number(req.nextUrl.searchParams.get("lat"));
      const lon = Number(req.nextUrl.searchParams.get("lon"));
      const withDistance = workplaces.map((x) => ({
        ...x, distance_km: Number.isFinite(lat) && Number.isFinite(lon) &&
          x.latitude != null && x.longitude != null
          ? Math.round(distanceKm(lat, lon, x.latitude, x.longitude) * 10) / 10 : null,
      }));
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        withDistance.sort((a, b) => (a.distance_km ?? Infinity) - (b.distance_km ?? Infinity));
      }
      return NextResponse.json({ workplaces: withDistance });
    }

    if (view === "entries") {
      if (["institution_admin", "reviewer"].includes(membership.role)) {
        const institution = await institutionAccess(id);
        if (!institution || !paid(institution)) return fail("An active institution payment is required.", 403);
      }
      if (membership.role === "student") {
        const studentMemId = await uniqueMembershipId(user.id, id) ?? membership.id;
        const [placements, entries, reviews] = await Promise.all([
          query(`
            select p.id, p.start_date::text, p.end_date::text, p.supervisor_name,
                   case when w.id is not null then json_build_object('name', w.name, 'address', w.address) end as workplaces
            from public.placements p
            left join public.workplaces w on w.id = p.workplace_id
            where p.student_membership_id = $1
          `, [studentMemId]),
          query(`
            select e.id, e.placement_id, e.entry_date::text, e.description, e.status, e.reviewer_note,
                   coalesce((select json_agg(json_build_object('id', a.id, 'original_name', a.original_name,
                                                             'review_flag', a.review_flag))
                             from public.attachments a where a.entry_id = e.id), '[]'::json) as attachments
            from public.entries e where e.student_membership_id = $1 order by e.entry_date desc limit 100
          `, [studentMemId]),
          query(`
            select id, period, record_version, decision, remarks, reviewer_name, reviewed_at
            from public.institutional_reviews where student_membership_id = $1 order by reviewed_at desc
          `, [studentMemId]),
        ]);
        return NextResponse.json({ placements, entries, reviews });
      }
      const entries = await query(`
        select e.id, e.entry_date::text, e.description, e.status, e.reviewer_note, e.student_membership_id,
               json_build_object('email', m.email, 'student_number', m.student_number, 'full_name', m.full_name,
                                 'department', m.department, 'session', m.session) as memberships,
               case when p.id is not null then json_build_object('workplaces',
                 case when w.id is not null then json_build_object('name', w.name) end) end as placements
        from public.entries e
        join public.memberships m on m.id = e.student_membership_id
        left join public.placements p on p.id = e.placement_id
        left join public.workplaces w on w.id = p.workplace_id
        where m.institution_id = $1 order by e.entry_date desc limit 100
      `, [id]);
      return NextResponse.json({ entries });
    }

    if (view === "roster") {
      if (!["institution_admin", "reviewer"].includes(membership.role)) {
        return fail("Institution staff access only.", 403);
      }
      const institution = await institutionAccess(id);
      if (!institution || !paid(institution)) return fail("An active institution payment is required.", 403);
      const [students, workplaces] = await Promise.all([
        query(`
          select id, email, full_name, student_number, department, session, course, claim_status,
                 invitation_status, role, active, created_at
          from public.memberships where institution_id = $1 order by email
        `, [id]),
        query("select id, name, verified_at from public.workplaces where institution_id = $1 order by name", [id]),
      ]);
      return NextResponse.json({ students, workplaces });
    }

    if (view === "reviews") {
      const studentId = membership.role === "student"
        ? membership.id : req.nextUrl.searchParams.get("studentId") || null;
      const reviews = await query(`
        select id, institution_id, student_membership_id, period, record_version, decision, remarks,
               reviewer_email, reviewer_name, reviewed_at
        from public.institutional_reviews
        where institution_id = $1 and ($2::uuid is null or student_membership_id = $2)
        order by reviewed_at desc
      `, [id, studentId]);
      return NextResponse.json({ reviews });
    }

    return fail("Unknown view.");
  } catch (error) {
    console.error("Data request failed", errorCode(error));
    return fail("Could not load this information.", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user) return fail("Sign in first.", 401);
    if (user.roleConflict) return fail(ACCOUNT_ROLE_CONFLICT, 409);
    const body = await req.json();

    // 1. Platform Admin Actions
    if (body.action === "approveInstitution") {
      if (!user.platformAdmin) return fail("Platform administrator only.", 403);
      await query("update public.institutions set status = 'approved' where id = $1 and status = 'pending'",
        [body.institutionId]);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "recordTeamPayment") {
      if (!user.platformAdmin) {
        return fail("Only authorized platform administrators can record team payments. School users cannot mark themselves paid.", 403);
      }
      const targetInstitutionId = String(body.institutionId ?? "").trim();
      if (!targetInstitutionId) return fail("Institution ID is required.");
      const amountKobo = Number(body.amountKobo ?? (Number(body.amount) * 100));
      if (!Number.isFinite(amountKobo) || amountKobo <= 0) {
        return fail("Payment amount must be a positive number.");
      }
      const receiptReference = String(body.receiptReference ?? "").trim();
      if (!receiptReference) return fail("Payment receipt reference is required.");
      const receivedDate = String(body.receivedDate ?? "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(receivedDate)) return fail("Valid received date (YYYY-MM-DD) is required.");
      const paymentMethod = String(body.paymentMethod ?? "bank_transfer").trim();
      const accessPeriodDays = Number(body.accessPeriodDays) || 365;

      const paymentId = await recordServerTeamPayment({
        institutionId: targetInstitutionId,
        amountKobo,
        currency: "NGN",
        paymentMethod,
        receivedDate,
        receiptReference,
        recordingAdminEmail: user.email,
        accessPeriodDays,
        notes: body.notes ? String(body.notes).trim() : undefined,
      });

      return NextResponse.json({ ok: true, paymentId });
    }

    // 2. Tenant Actions
    const membership = user.membership;
    if (!membership) return fail("No institution membership found.", 403);
    const institutionId = membership.institution_id;
    const institution = await institutionAccess(institutionId);

    if (["institution_admin", "reviewer"].includes(membership.role) && (!institution || !paid(institution))) {
      return fail("An active institution payment is required.", 403);
    }

    if (body.action === "addStudent") {
      if (membership.role !== "institution_admin") return fail("Institution administrator only.", 403);
      const email = String(body.email ?? "").trim().toLowerCase();
      const fullName = String(body.fullName ?? "").trim();
      const matricNumber = String(body.matricNumber ?? body.studentNumber ?? "").trim().toUpperCase();
      const department = String(body.department ?? "").trim();
      const session = String(body.session ?? "").trim();
      const course = body.course ? String(body.course).trim() : null;

      if (!fullName || fullName.length < 2) return fail("Student full name is required (at least 2 characters).");
      if (!matricNumber || matricNumber.length < 2) return fail("Registration/matriculation number is required.");
      if (!department || department.length < 2) return fail("Department is required.");
      if (!session) return fail("Academic session is required.");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Enter a valid student email.");
      if (await hasOtherMembershipRole(email, "student")) return fail(ACCOUNT_ROLE_CONFLICT, 409);

      // Check duplicate email in same institution
      const existingEmail = await maybeOne(
        "select id from public.memberships where institution_id = $1 and email ilike $2 limit 1",
        [institutionId, email],
      );
      if (existingEmail) return fail("This email is already on the institution's roster.", 409);

      // Check duplicate matriculation number in same institution and session
      const existingMatric = await maybeOne(`
        select id from public.memberships
        where institution_id = $1 and session ilike $2 and student_number ilike $3 limit 1
      `, [institutionId, session, matricNumber]);
      if (existingMatric) return fail("A student with this matriculation/registration number already exists in this session.", 409);

      try {
        const newStudent = await maybeOne<{ id: string }>(`
          insert into public.memberships (institution_id, email, role, full_name, student_number, department,
                                          session, course, claim_status, invitation_status, active)
          values ($1, $2, 'student', $3, $4, $5, $6, $7, 'eligible', 'sent', true) returning id
        `, [institutionId, email, fullName, matricNumber, department, session, course]);
        if (!newStudent) return fail("Could not add student to roster.", 409);
        return NextResponse.json({ ok: true, id: newStudent.id }, { status: 201 });
      } catch (error) {
        if (errorCode(error) === "23P01") return fail(ACCOUNT_ROLE_CONFLICT, 409);
        return fail("Could not add student to roster.", 409);
      }
    }

    if (body.action === "correctStudentIdentity") {
      if (membership.role !== "institution_admin") return fail("Institution administrator only.", 403);
      const reason = String(body.reason ?? "").trim();
      if (!reason) return fail("A mandatory, clear justification reason is required for identity corrections.");

      const targetId = String(body.studentId ?? body.membershipId ?? "").trim();
      if (!targetId) return fail("Student record ID is required.");

      const student = await findByRequestId<{
        id: string;
        email: string;
        full_name: string | null;
        student_number: string | null;
        department: string | null;
        session: string | null;
        course: string | null;
      }>(`
        select id, email, full_name, student_number, department, session, course
        from public.memberships where id = $1 and institution_id = $2 and role = 'student'
      `, [targetId, institutionId]);

      if (!student) return fail("Student record not found in this institution.", 404);

      if (denySelfReview(user.email, student.email)) {
        return fail("Students cannot correct their own school-controlled identity details.", 403);
      }

      const newFullName = body.fullName !== undefined ? String(body.fullName).trim() : student.full_name;
      const newMatric = (body.matricNumber || body.studentNumber) !== undefined
        ? String(body.matricNumber || body.studentNumber).trim().toUpperCase() : student.student_number;
      const newDepartment = body.department !== undefined ? String(body.department).trim() : student.department;
      const newSession = body.session !== undefined ? String(body.session).trim() : student.session;
      const newCourse = body.course !== undefined ? String(body.course).trim() : student.course;
      const newEmail = body.email !== undefined ? String(body.email).trim().toLowerCase() : student.email;

      if (newEmail !== student.email) {
        if (await hasOtherMembershipRole(newEmail, "student")) return fail(ACCOUNT_ROLE_CONFLICT, 409);
        const dupEmail = await maybeOne(`
          select id from public.memberships where institution_id = $1 and email ilike $2 and id <> $3 limit 1
        `, [institutionId, newEmail, student.id]);
        if (dupEmail) return fail("A student record with the updated email already exists in this institution.", 409);
      }

      if (newMatric !== student.student_number || newSession !== student.session) {
        const dupMatric = await maybeOne(`
          select id from public.memberships
          where institution_id = $1 and student_number ilike $2 and session ilike $3 and id <> $4 limit 1
        `, [institutionId, newMatric, newSession, student.id]);
        if (dupMatric) return fail("A student record with the updated matriculation number already exists in this session.", 409);
      }

      const oldValues = {
        fullName: student.full_name,
        studentNumber: student.student_number,
        department: student.department,
        session: student.session,
        course: student.course,
        email: student.email,
      };

      const newValues = {
        fullName: newFullName,
        studentNumber: newMatric,
        department: newDepartment,
        session: newSession,
        course: newCourse,
        email: newEmail,
      };

      try {
        const correction = await maybeOne(`
          with corrected as (
            update public.memberships set full_name = $3, student_number = $4, department = $5,
                                          session = $6, course = $7, email = $8
            where id = $1 and institution_id = $2 and role = 'student'
            returning id, institution_id
          )
          insert into public.student_identity_corrections (institution_id, student_membership_id, actor_email,
                                                            reason, old_values, new_values)
          select institution_id, id, $9, $10, $11::jsonb, $12::jsonb from corrected returning id
        `, [student.id, institutionId, newFullName, newMatric, newDepartment, newSession, newCourse, newEmail,
          user.email, reason, oldValues, newValues]);
        if (!correction) return fail("Student record not found in this institution.", 404);
      } catch (error) {
        if (errorCode(error) === "23P01") return fail(ACCOUNT_ROLE_CONFLICT, 409);
        throw error;
      }
      return NextResponse.json({ ok: true, correction: { oldValues, newValues } });
    }

    if (body.action === "updateStudentProfile" || body.action === "updateStudentPersonalProfile") {
      if (membership.role !== "student") return fail("Student access required.", 403);
      if (hasSchoolControlledFields(body)) {
        return fail(SCHOOL_CONTROLLED_MESSAGE, 400);
      }
      return NextResponse.json({
        ok: true,
        profile: {
          photoUrl: body.photoUrl ? String(body.photoUrl).trim() : undefined,
          phone: body.phone ? String(body.phone).trim() : undefined,
          bio: body.bio ? String(body.bio).trim() : undefined,
        },
      });
    }

    if (body.action === "reviewInstitutionalReport" || body.action === "submitInstitutionalReview") {
      if (!["institution_admin", "supervisor", "reviewer"].includes(membership.role)) {
        return fail("Reviewer access required.", 403);
      }
      const targetStudentId = String(body.studentId ?? body.studentMembershipId ?? "").trim();
      if (!targetStudentId) return fail("Target student ID is required.");

      const student = await findByRequestId<{ id: string; email: string }>(
        "select id, email from public.memberships where id = $1 and institution_id = $2",
        [targetStudentId, institutionId],
      );
      if (!student) {
        return fail("Student record not found in this institution.", 404);
      }

      // Block self-review: student cannot review their own submissions
      if (denySelfReview(user.email, student.email)) {
        return fail("Students cannot review their own submissions.", 403);
      }

      const remarks = String(body.remarks ?? "").trim();
      if (!remarks) return fail("Review remarks are mandatory.");

      const decision = String(body.decision ?? "").trim();
      if (decision !== "approved" && decision !== "needs_changes") {
        return fail("Decision must be 'approved' or 'needs_changes'.");
      }

      const period = String(body.period ?? "").trim();
      if (!period) return fail("Review period is required.");
      const recordVersion = Number(body.recordVersion) || 1;

      await query(`
        insert into public.institutional_reviews (institution_id, student_membership_id, period, record_version,
                                                  decision, remarks, reviewer_email, reviewer_name)
        values ($1, $2, $3, $4, $5, $6, $7, $8)
      `, [institutionId, student.id, period, recordVersion, decision, remarks,
        user.email, membership.full_name || user.email.split("@")[0]]);

      return NextResponse.json({ ok: true });
    }

    if (body.action === "resendStudentInvitation") {
      if (membership.role !== "institution_admin") return fail("Institution administrator only.", 403);
      const targetId = String(body.studentId ?? body.membershipId ?? "").trim();
      const student = await findByRequestId<{ id: string; claim_status: string }>(
        "select id, claim_status from public.memberships where id = $1 and institution_id = $2",
        [targetId, institutionId],
      );
      if (!student) return fail("Student record not found.", 404);
      if (student.claim_status === "deactivated") return fail("Cannot resend invitation to a deactivated student record.");

      await query(
        "update public.memberships set invitation_status = 'sent' where id = $1 and institution_id = $2",
        [student.id, institutionId],
      );
      return NextResponse.json({ ok: true });
    }

    if (body.action === "addWorkplace") {
      if (membership.role !== "institution_admin") return fail("Institution administrator only.", 403);
      const name = String(body.name ?? "").trim();
      const address = String(body.address ?? "").trim();
      const lat = Number(body.latitude);
      const lon = Number(body.longitude);
      if (name.length < 3 || address.length < 5 || !Number.isFinite(lat) ||
          !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        return fail("Choose a valid place from Google Maps.");
      }
      await query(`
        insert into public.workplaces (institution_id, name, address, latitude, longitude,
                                      google_place_id, verified_by, verified_at)
        values ($1, $2, $3, $4, $5, $6, $7, now())
      `, [institutionId, name, address, lat, lon, String(body.placeId ?? ""), user.id]);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "addPlacement") {
      if (membership.role !== "institution_admin") return fail("Institution administrator only.", 403);
      const [student, workplace] = await Promise.all([
        findByRequestId<{ id: string }>(
          "select id from public.memberships where id = $1 and institution_id = $2 and role = 'student'",
          [body.studentId, institutionId],
        ),
        findByRequestId<{ id: string }>(
          "select id from public.workplaces where id = $1 and institution_id = $2 and verified_at is not null",
          [body.workplaceId, institutionId],
        ),
      ]);
      if (!student || !workplace || !/^\d{4}-\d{2}-\d{2}$/.test(body.startDate ?? "") ||
          !/^\d{4}-\d{2}-\d{2}$/.test(body.endDate ?? "") ||
          body.endDate < body.startDate) return fail("Choose a student, verified workplace, and valid dates.");
      await query(`
        insert into public.placements (institution_id, student_membership_id, workplace_id,
                                      start_date, end_date, supervisor_name)
        values ($1, $2, $3, $4, $5, $6)
      `, [institutionId, student.id, workplace.id, body.startDate, body.endDate,
        String(body.supervisorName ?? "").trim().slice(0, 120)]);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "addEntry") {
      if (membership.role !== "student") return fail("Student access required.", 403);
      const selfId = await uniqueMembershipId(user.id, institutionId);
      const placement = selfId && await findByRequestId<{ id: string; start_date: string; end_date: string }>(`
        select id, start_date::text, end_date::text from public.placements
        where id = $1 and student_membership_id = $2
      `, [body.placementId, selfId]);
      const description = String(body.description ?? "").trim();
      const date = String(body.entryDate ?? "");
      if (!placement || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          date < placement.start_date || date > placement.end_date ||
          description.length < 10 || description.length > 5000) {
        return fail("Enter a date within your placement and 10–5000 characters of work done.");
      }
      try {
        const entry = await maybeOne<{ id: string }>(`
          insert into public.entries (placement_id, student_membership_id, entry_date, description)
          values ($1, $2, $3, $4) returning id
        `, [placement.id, selfId, date, description]);
        if (entry) return NextResponse.json({ id: entry.id }, { status: 201 });
      } catch (error) {
        console.error("Entry insert failed", errorCode(error));
      }
      return fail("An entry already exists for this date, or it could not be saved.", 409);
    }

    if (body.action === "reviewEntry") {
      if (!["supervisor", "institution_admin", "reviewer"].includes(membership.role)) return fail("Reviewer access required.", 403);
      const status = body.status;
      if (status !== "approved" && status !== "needs_changes") return fail("Choose an outcome.");
      const entry = await findByRequestId<{ id: string; student_email: string }>(`
        select e.id, m.email as student_email from public.entries e
        join public.memberships m on m.id = e.student_membership_id
        where e.id = $1 and m.institution_id = $2
      `, [body.entryId, institutionId]);
      if (!entry) return fail("Entry not found.", 404);
      if (denySelfReview(user.email, entry.student_email)) {
        return fail("Students cannot review their own submissions.", 403);
      }
      await query(`
        update public.entries set status = $2, reviewer_note = $3, reviewed_by = $4, reviewed_at = now()
        where id = $1
      `, [entry.id, status, String(body.note ?? "").trim().slice(0, 1000), user.id]);
      return NextResponse.json({ ok: true });
    }

    return fail("Unknown action.");
  } catch (error) {
    console.error("Data mutation failed", errorCode(error));
    return fail("The change could not be saved.", 500);
  }
}
