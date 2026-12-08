import { NextRequest, NextResponse } from "next/server";
import { publicClient } from "@/lib/supabase";
import { maybeOne } from "@/lib/database";
import { emailDomain, fail, isInstitutionalDomain } from "@/lib/server";

export async function POST(req: NextRequest) {
  try {
    const { email: rawEmail, kind, institutionId } = await req.json();
    const email = String(rawEmail ?? "").trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail("Enter a valid email address.");
    if (kind === "student") {
      if (!institutionId) return fail("Choose your institution.");
      const membership = await maybeOne(
        `select id from public.memberships
         where institution_id::text = $1 and email = $2 and role = 'student' and active`,
        [String(institutionId), email],
      );
      if (!membership) return fail("This address is not on the institution's student list.", 403);
    } else if (kind === "institution") {
      if (!isInstitutionalDomain(emailDomain(email))) {
        return fail("Use an official institution email address.", 403);
      }
    } else {
      return fail("Choose student or institution access.");
    }
    const { error } = await publicClient().auth.signInWithOtp({
      email, options: { shouldCreateUser: true },
    });
    if (error) return fail(error.message, 429);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("OTP request failed", error);
    return fail("Could not send the code. Try again shortly.", 500);
  }
}
