import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { adminClient } from "../../../lib/supabase";
import { caller, fail, isPlatformAdmin } from "../../../lib/server";
import {
  buildWaitlistEntries,
  fromWaitlistRow,
  toWaitlistRow,
  validateWaitlist,
  type WaitlistInput,
  type WaitlistRow,
  type WaitlistStatus,
} from "../../../lib/waitlist";

const STATUSES: WaitlistStatus[] = ["pending", "contacted", "onboarding", "onboarded", "declined"];

function serverConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
}

/** Public: join the waitlist. No account needed. */
export async function POST(req: NextRequest) {
  let body: WaitlistInput;
  try {
    body = await req.json();
  } catch {
    return fail("Send the form as JSON.");
  }

  const result = validateWaitlist(body);
  if (!result.ok) {
    // Bots that fill the hidden field get a normal-looking reply and nothing is saved.
    if (result.spam) return NextResponse.json({ ok: true, entries: 0 }, { status: 201 });
    return NextResponse.json({ error: "Check the highlighted fields.", fields: result.errors }, { status: 400 });
  }

  if (!serverConfigured()) {
    return NextResponse.json(
      { error: "The waitlist is running in demo mode.", demo: true },
      { status: 503 },
    );
  }

  const entries = buildWaitlistEntries(result, randomUUID(), randomUUID);
  const db = adminClient();
  let saved = 0;
  let alreadyListed = 0;
  try {
    for (const entry of entries) {
      const { error } = await db.from("waitlist_applications").insert(toWaitlistRow(entry));
      if (!error) saved += 1;
      else if (error.code === "23505") alreadyListed += 1; // unique index: same kind, organisation and email
      else throw error;
    }
  } catch (error) {
    console.error("Waitlist insert failed", error);
    return fail("Could not join the waitlist. Try again shortly.", 500);
  }

  return NextResponse.json(
    { ok: true, entries: saved, alreadyListed },
    { status: saved ? 201 : 200 },
  );
}

/** Platform admin: list waitlist entries, newest first. Optional ?status= and ?kind= filters. */
export async function GET(req: NextRequest) {
  if (!serverConfigured()) return fail("The waitlist is running in demo mode.", 503);
  const user = await caller(req);
  if (!user || !isPlatformAdmin(user.email)) return fail("Platform admin access required.", 403);

  let query = adminClient().from("waitlist_applications").select("*")
    .order("created_at", { ascending: false }).limit(500);
  const status = req.nextUrl.searchParams.get("status");
  const kind = req.nextUrl.searchParams.get("kind");
  if (status && STATUSES.includes(status as WaitlistStatus)) query = query.eq("status", status);
  if (kind === "school" || kind === "business") query = query.eq("kind", kind);

  const { data, error } = await query;
  if (error) {
    console.error("Waitlist list failed", error);
    return fail("Could not load the waitlist.", 500);
  }
  return NextResponse.json({ entries: (data ?? []).map((row) => fromWaitlistRow(row as WaitlistRow)) });
}

/** Platform admin: move an entry along the desk's follow-up steps. */
export async function PATCH(req: NextRequest) {
  if (!serverConfigured()) return fail("The waitlist is running in demo mode.", 503);
  const user = await caller(req);
  if (!user || !isPlatformAdmin(user.email)) return fail("Platform admin access required.", 403);

  let body: { id?: unknown; status?: unknown };
  try {
    body = await req.json();
  } catch {
    return fail("Send the update as JSON.");
  }
  const id = String(body.id ?? "");
  const status = String(body.status ?? "") as WaitlistStatus;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return fail("Unknown waitlist entry.");
  if (!STATUSES.includes(status)) return fail("Choose a valid status.");

  const { data, error } = await adminClient().from("waitlist_applications")
    .update({ status }).eq("id", id).select("*").maybeSingle();
  if (error) {
    console.error("Waitlist update failed", error);
    return fail("Could not update the entry.", 500);
  }
  if (!data) return fail("Unknown waitlist entry.", 404);
  return NextResponse.json({ entry: fromWaitlistRow(data as WaitlistRow) });
}
