import { NextRequest, NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase";
import { caller, fail, isPlatformAdmin, paid } from "@/lib/server";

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
        .select("id,name,domain,applicant_email,status,access_expires_at")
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
      if (membership.role === "institution_admin") {
        const { data: institution } = await db.from("institutions")
          .select("status,access_expires_at").eq("id", id).single();
        if (!institution || !paid(institution)) return fail("An active institution payment is required.", 403);
      }
      if (membership.role === "student") {
        const { data: self } = await db.from("memberships").select("id")
          .eq("user_id", user.id).single();
        const { data: placements } = await db.from("placements")
          .select("id,start_date,end_date,supervisor_name,workplaces(name,address)")
          .eq("student_membership_id", self?.id ?? "");
        const { data: entries } = await db.from("entries")
          .select("id,placement_id,entry_date,description,status,reviewer_note,attachments(id,original_name,review_flag)")
          .eq("student_membership_id", self?.id ?? "")
          .order("entry_date", { ascending: false }).limit(100);
        return NextResponse.json({ placements: placements ?? [], entries: entries ?? [] });
      }
      const { data: entries } = await db.from("entries")
        .select("id,entry_date,description,status,reviewer_note,student_membership_id,memberships(email,student_number),placements(workplaces(name))")
        .order("entry_date", { ascending: false }).limit(100);
      const { data: members } = await db.from("memberships").select("id")
        .eq("institution_id", id);
      const memberIds = new Set((members ?? []).map((m) => m.id));
      return NextResponse.json({ entries: (entries ?? []).filter((x) => memberIds.has(x.student_membership_id)) });
    }
    if (view === "roster") {
      if (membership.role !== "institution_admin") return fail("Institution administrator only.", 403);
      const { data: institution } = await db.from("institutions")
        .select("status,access_expires_at").eq("id", id).single();
      if (!institution || !paid(institution)) return fail("An active institution payment is required.", 403);
      const [{ data: students }, { data: workplaces }] = await Promise.all([
        db.from("memberships").select("id,email,student_number,role,active")
          .eq("institution_id", id).order("email"),
        db.from("workplaces").select("id,name,verified_at")
          .eq("institution_id", id).order("name"),
      ]);
      return NextResponse.json({ students: students ?? [], workplaces: workplaces ?? [] });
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
    if (body.action === "approveInstitution") {
      if (!isPlatformAdmin(user.email)) return fail("Platform administrator only.", 403);
      const { error } = await db.from("institutions").update({ status: "approved" })
        .eq("id", body.institutionId).eq("status", "pending");
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }
    const membership = user.membership;
    if (!membership) return fail("No institution membership found.", 403);
    const institutionId = membership.institution_id;
    const { data: institution } = await db.from("institutions")
      .select("status,access_expires_at").eq("id", institutionId).single();
    if (membership.role === "institution_admin" && (!institution || !paid(institution))) {
      return fail("An active institution payment is required.", 403);
    }
    if (body.action === "addStudent") {
      if (membership.role !== "institution_admin") return fail("Institution administrator only.", 403);
      const email = String(body.email ?? "").trim().toLowerCase();
      const studentNumber = String(body.studentNumber ?? "").trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Enter a valid student email.");
      const { error } = await db.from("memberships").insert({
        institution_id: institutionId, email, role: "student", student_number: studentNumber || null,
      });
      if (error) return fail("This email is already on the institution's roster.", 409);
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
      if (!["supervisor", "institution_admin"].includes(membership.role)) return fail("Reviewer access required.", 403);
      const status = body.status;
      if (status !== "approved" && status !== "needs_changes") return fail("Choose an outcome.");
      const { data: entry } = await db.from("entries")
        .select("id,student_membership_id").eq("id", body.entryId).single();
      const { data: student } = await db.from("memberships")
        .select("institution_id").eq("id", entry?.student_membership_id ?? "").single();
      if (!entry || student?.institution_id !== institutionId) return fail("Entry not found.", 404);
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
