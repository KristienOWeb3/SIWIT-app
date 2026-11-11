import { NextRequest, NextResponse } from "next/server";
import { adminClient } from "../../../lib/supabase";
import { caller, denySelfReview, fail, hasSchoolControlledFields, isPlatformAdmin, paid, SCHOOL_CONTROLLED_MESSAGE } from "../../../lib/server";
import { recordServerTeamPayment } from "../../../lib/billing";

function distanceKm(a: number, b: number, c: number, d: number) {
  const radians = Math.PI / 180;
  const lat = (c - a) * radians;
  const lon = (d - b) * radians;
  const h = Math.sin(lat / 2) ** 2 +
    Math.cos(a * radians) * Math.cos(c * radians) * Math.sin(lon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export async function GET(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user) return fail("Sign in first.", 401);
    const db = adminClient();
    const view = req.nextUrl.searchParams.get("view");

    if (view === "admin") {
      if (!isPlatformAdmin(user.email)) return fail("Platform administrator only.", 403);
      const { data } = await db.from("institutions")
        .select("id,name,domain,applicant_email,status,access_expires_at,created_by_admin_email,intended_owner_email,intended_owner_name,official_contact_email,owner_claimed,owner_claimed_at,evidence_record,created_at")
        .order("created_at", { ascending: false });
      return NextResponse.json({ institutions: data ?? [] });
    }

    const membership = user.membership;
    if (!membership) return fail("No institution membership found.", 403);
    const id = membership.institution_id;

    if (view === "workplaces") {
      const { data } = await db.from("workplaces")
        .select("id,name,address,latitude,longitude,google_place_id,website,verified_at")
        .eq("institution_id", id).not("verified_at", "is", null).order("name");
      const lat = Number(req.nextUrl.searchParams.get("lat"));
      const lon = Number(req.nextUrl.searchParams.get("lon"));
      const withDistance = (data ?? []).map((x) => ({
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
        const { data: institution } = await db.from("institutions")
          .select("status,access_expires_at").eq("id", id).single();
        if (!institution || !paid(institution)) return fail("An active institution payment is required.", 403);
      }
      if (membership.role === "student") {
        const { data: self } = await db.from("memberships").select("id")
          .eq("user_id", user.id).eq("institution_id", id).single();
        const studentMemId = self?.id ?? membership.id;
        const [{ data: placements }, { data: entries }, { data: reviews }] = await Promise.all([
          db.from("placements")
            .select("id,start_date,end_date,supervisor_name,workplaces(name,address)")
            .eq("student_membership_id", studentMemId),
          db.from("entries")
            .select("id,placement_id,entry_date,description,status,reviewer_note,attachments(id,original_name,review_flag)")
            .eq("student_membership_id", studentMemId)
            .order("entry_date", { ascending: false }).limit(100),
          db.from("institutional_reviews")
            .select("id,period,record_version,decision,remarks,reviewer_name,reviewed_at")
            .eq("student_membership_id", studentMemId)
            .order("reviewed_at", { ascending: false }),
        ]);
        return NextResponse.json({
          placements: placements ?? [],
          entries: entries ?? [],
          reviews: reviews ?? [],
        });
      }
      const { data: entries } = await db.from("entries")
        .select("id,entry_date,description,status,reviewer_note,student_membership_id,memberships(email,student_number,full_name,department,session),placements(workplaces(name))")
        .order("entry_date", { ascending: false }).limit(100);
      const { data: members } = await db.from("memberships").select("id")
        .eq("institution_id", id);
      const memberIds = new Set((members ?? []).map((m) => m.id));
      return NextResponse.json({ entries: (entries ?? []).filter((x) => memberIds.has(x.student_membership_id)) });
    }

    if (view === "roster") {
      if (!["institution_admin", "reviewer"].includes(membership.role)) {
        return fail("Institution staff access only.", 403);
      }
      const { data: institution } = await db.from("institutions")
        .select("status,access_expires_at").eq("id", id).single();
      if (!institution || !paid(institution)) return fail("An active institution payment is required.", 403);
      const [{ data: students }, { data: workplaces }] = await Promise.all([
        db.from("memberships")
          .select("id,email,full_name,student_number,department,session,course,claim_status,invitation_status,role,active,created_at")
          .eq("institution_id", id).order("email"),
        db.from("workplaces").select("id,name,verified_at")
          .eq("institution_id", id).order("name"),
      ]);
      return NextResponse.json({ students: students ?? [], workplaces: workplaces ?? [] });
    }

    if (view === "reviews") {
      const studentId = req.nextUrl.searchParams.get("studentId");
      let query = db.from("institutional_reviews")
        .select("id,institution_id,student_membership_id,period,record_version,decision,remarks,reviewer_email,reviewer_name,reviewed_at")
        .eq("institution_id", id);

      if (membership.role === "student") {
        query = query.eq("student_membership_id", membership.id);
      } else if (studentId) {
        query = query.eq("student_membership_id", studentId);
      }
      const { data: reviews, error } = await query.order("reviewed_at", { ascending: false });
      if (error) throw error;
      return NextResponse.json({ reviews: reviews ?? [] });
    }

    return fail("Unknown view.");
  } catch (error) {
    console.error("Data request failed", error);
    return fail("Could not load this information.", 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await caller(req);
    if (!user) return fail("Sign in first.", 401);
    const body = await req.json();
    const db = adminClient();

    // 1. Platform Admin Actions
    if (body.action === "approveInstitution") {
      if (!isPlatformAdmin(user.email)) return fail("Platform administrator only.", 403);
      const { error } = await db.from("institutions").update({ status: "approved" })
        .eq("id", body.institutionId).eq("status", "pending");
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (body.action === "recordTeamPayment") {
      if (!isPlatformAdmin(user.email)) {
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
    const { data: institution } = await db.from("institutions")
      .select("status,access_expires_at").eq("id", institutionId).single();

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

      // Check duplicate email in same institution
      const { data: existingEmail } = await db.from("memberships")
        .select("id").eq("institution_id", institutionId).ilike("email", email).maybeSingle();
      if (existingEmail) return fail("This email is already on the institution's roster.", 409);

      // Check duplicate matriculation number in same institution and session
      const { data: existingMatric } = await db.from("memberships")
        .select("id").eq("institution_id", institutionId).ilike("session", session).ilike("student_number", matricNumber).maybeSingle();
      if (existingMatric) return fail("A student with this matriculation/registration number already exists in this session.", 409);

      const { data: newStudent, error } = await db.from("memberships").insert({
        institution_id: institutionId,
        email,
        role: "student",
        full_name: fullName,
        student_number: matricNumber,
        department,
        session,
        course,
        claim_status: "eligible",
        invitation_status: "sent",
        active: true,
      }).select("id").single();

      if (error || !newStudent) return fail("Could not add student to roster.", 409);
      return NextResponse.json({ ok: true, id: newStudent.id }, { status: 201 });
    }

    if (body.action === "correctStudentIdentity") {
      if (membership.role !== "institution_admin") return fail("Institution administrator only.", 403);
      const reason = String(body.reason ?? "").trim();
      if (!reason) return fail("A mandatory, clear justification reason is required for identity corrections.");

      const targetId = String(body.studentId ?? body.membershipId ?? "").trim();
      if (!targetId) return fail("Student record ID is required.");

      const { data: student } = await db.from("memberships")
        .select("id,email,full_name,student_number,department,session,course,institution_id")
        .eq("id", targetId).eq("institution_id", institutionId).eq("role", "student").single();

      if (!student) return fail("Student record not found in this institution.", 404);

      // Deny self-correction: A student who holds a staff role cannot edit their own identity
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
        const { data: dupEmail } = await db.from("memberships")
          .select("id").eq("institution_id", institutionId).ilike("email", newEmail).neq("id", student.id).maybeSingle();
        if (dupEmail) return fail("A student record with the updated email already exists in this institution.", 409);
      }

      if (newMatric !== student.student_number || newSession !== student.session) {
        const { data: dupMatric } = await db.from("memberships")
          .select("id").eq("institution_id", institutionId).ilike("student_number", newMatric).ilike("session", newSession).neq("id", student.id).maybeSingle();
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

      const { error: logError } = await db.from("student_identity_corrections").insert({
        institution_id: institutionId,
        student_membership_id: student.id,
        actor_email: user.email,
        reason,
        old_values: oldValues,
        new_values: newValues,
      });
      if (logError) console.error("Identity correction audit log failed", logError);

      const { error: updateError } = await db.from("memberships").update({
        full_name: newFullName,
        student_number: newMatric,
        department: newDepartment,
        session: newSession,
        course: newCourse,
        email: newEmail,
      }).eq("id", student.id);

      if (updateError) throw updateError;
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

      const { data: student } = await db.from("memberships")
        .select("id,email,institution_id,department,session").eq("id", targetStudentId).single();
      if (!student || student.institution_id !== institutionId) {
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

      const { error: reviewError } = await db.from("institutional_reviews").insert({
        institution_id: institutionId,
        student_membership_id: student.id,
        period,
        record_version: recordVersion,
        decision,
        remarks,
        reviewer_email: user.email,
        reviewer_name: membership.full_name || user.email.split("@")[0],
      });
      if (reviewError) throw reviewError;

      return NextResponse.json({ ok: true });
    }

    if (body.action === "resendStudentInvitation") {
      if (membership.role !== "institution_admin") return fail("Institution administrator only.", 403);
      const targetId = String(body.studentId ?? body.membershipId ?? "").trim();
      const { data: student } = await db.from("memberships")
        .select("id,claim_status,invitation_status").eq("id", targetId).eq("institution_id", institutionId).single();
      if (!student) return fail("Student record not found.", 404);
      if (student.claim_status === "deactivated") return fail("Cannot resend invitation to a deactivated student record.");

      const { error } = await db.from("memberships").update({
        invitation_status: "sent",
      }).eq("id", student.id);
      if (error) throw error;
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
      const { error } = await db.from("workplaces").insert({
        institution_id: institutionId, name, address, latitude: lat, longitude: lon,
        google_place_id: String(body.placeId ?? ""), verified_by: user.id,
        verified_at: new Date().toISOString(),
      });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (body.action === "addPlacement") {
      if (membership.role !== "institution_admin") return fail("Institution administrator only.", 403);
      const { data: student } = await db.from("memberships").select("id")
        .eq("id", body.studentId).eq("institution_id", institutionId)
        .eq("role", "student").single();
      const { data: workplace } = await db.from("workplaces").select("id")
        .eq("id", body.workplaceId).eq("institution_id", institutionId)
        .not("verified_at", "is", null).single();
      if (!student || !workplace || !/^\d{4}-\d{2}-\d{2}$/.test(body.startDate ?? "") ||
          !/^\d{4}-\d{2}-\d{2}$/.test(body.endDate ?? "") ||
          body.endDate < body.startDate) return fail("Choose a student, verified workplace, and valid dates.");
      const { error } = await db.from("placements").insert({
        institution_id: institutionId, student_membership_id: student.id,
        workplace_id: workplace.id, start_date: body.startDate, end_date: body.endDate,
        supervisor_name: String(body.supervisorName ?? "").trim().slice(0, 120),
      });
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    if (body.action === "addEntry") {
      if (membership.role !== "student") return fail("Student access required.", 403);
      const { data: self } = await db.from("memberships").select("id")
        .eq("user_id", user.id).eq("institution_id", institutionId).single();
      const { data: placement } = await db.from("placements")
        .select("id,start_date,end_date").eq("id", body.placementId)
        .eq("student_membership_id", self?.id ?? "").single();
      const description = String(body.description ?? "").trim();
      const date = String(body.entryDate ?? "");
      if (!placement || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          date < placement.start_date || date > placement.end_date ||
          description.length < 10 || description.length > 5000) {
        return fail("Enter a date within your placement and 10–5000 characters of work done.");
      }
      const { data, error } = await db.from("entries").insert({
        placement_id: placement.id, student_membership_id: self!.id,
        entry_date: date, description,
      }).select("id").single();
      if (error) return fail("An entry already exists for this date, or it could not be saved.", 409);
      return NextResponse.json({ id: data.id }, { status: 201 });
    }

    if (body.action === "reviewEntry") {
      if (!["supervisor", "institution_admin", "reviewer"].includes(membership.role)) return fail("Reviewer access required.", 403);
      const status = body.status;
      if (status !== "approved" && status !== "needs_changes") return fail("Choose an outcome.");
      const { data: entry } = await db.from("entries")
        .select("id,student_membership_id").eq("id", body.entryId).single();
      const { data: student } = await db.from("memberships")
        .select("institution_id,email").eq("id", entry?.student_membership_id ?? "").single();
      if (!entry || student?.institution_id !== institutionId) return fail("Entry not found.", 404);
      if (denySelfReview(user.email, student.email)) {
        return fail("Students cannot review their own submissions.", 403);
      }
      const { error } = await db.from("entries").update({
        status, reviewer_note: String(body.note ?? "").trim().slice(0, 1000),
        reviewed_by: user.id, reviewed_at: new Date().toISOString(),
      }).eq("id", entry.id);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }

    return fail("Unknown action.");
  } catch (error) {
    console.error("Data mutation failed", error);
    return fail("The change could not be saved.", 500);
  }
}
