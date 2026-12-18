import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { databaseConfigured, maybeOne, query } from "../../../lib/database";
import { caller, fail } from "../../../lib/server";
import { clientAddress, LIMITS, limited } from "../../../lib/rate-limit";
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

  if (!databaseConfigured()) {
    return NextResponse.json(
      { error: "The waitlist is running in demo mode.", demo: true },
      { status: 503 },
    );
  }

  const tooMany = await limited(LIMITS.waitlist, clientAddress(req));
  if (tooMany) return tooMany;

  const entries = buildWaitlistEntries(result, randomUUID(), randomUUID);
  let saved = 0;
  try {
    const inserted = await query<{ id: string }>(`
      insert into public.waitlist_applications (
        id, submission_id, kind, status, organisation_name, state, city,
        contact_name, contact_role, contact_email, contact_phone,
        official_email_domain, details, notes, created_at
      )
      select id, submission_id, kind, status, organisation_name, state, city,
             contact_name, contact_role, contact_email, contact_phone,
             official_email_domain, details, notes, created_at
      from jsonb_populate_recordset(null::public.waitlist_applications, $1::jsonb)
      on conflict (kind, lower(organisation_name), contact_email) do nothing
      returning id
    `, [JSON.stringify(entries.map(toWaitlistRow))]);
    saved = inserted.length;
  } catch {
    console.error("Waitlist insert failed");
    return fail("Could not join the waitlist. Try again shortly.", 500);
  }

  return NextResponse.json(
    { ok: true, entries: saved, alreadyListed: entries.length - saved },
    { status: saved ? 201 : 200 },
  );
}

/** Platform admin: list waitlist entries, newest first. Optional ?status= and ?kind= filters. */
export async function GET(req: NextRequest) {
  if (!databaseConfigured()) return fail("The waitlist is running in demo mode.", 503);
  const user = await caller(req);
  if (!user?.platformAdmin) return fail("Platform admin access required.", 403);

  const status = req.nextUrl.searchParams.get("status") as WaitlistStatus | null;
  const kind = req.nextUrl.searchParams.get("kind");
  try {
    const rows = await query<{ entry: WaitlistRow }>(`
      select to_jsonb(entry) as entry
      from public.waitlist_applications as entry
      where ($1::text is null or status = $1) and ($2::text is null or kind = $2)
      order by created_at desc
      limit 500
    `, [status && STATUSES.includes(status) ? status : null, kind === "school" || kind === "business" ? kind : null]);
    return NextResponse.json({ entries: rows.map(({ entry }) => fromWaitlistRow(entry)) });
  } catch {
    console.error("Waitlist list failed");
    return fail("Could not load the waitlist.", 500);
  }
}

/** Platform admin: move an entry along the desk's follow-up steps. */
export async function PATCH(req: NextRequest) {
  if (!databaseConfigured()) return fail("The waitlist is running in demo mode.", 503);
  const user = await caller(req);
  if (!user?.platformAdmin) return fail("Platform admin access required.", 403);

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

  try {
    const row = await maybeOne<{ entry: WaitlistRow }>(`
      update public.waitlist_applications as entry set status = $1 where id = $2
      returning to_jsonb(entry) as entry
    `, [status, id]);
    if (!row) return fail("Unknown waitlist entry.", 404);
    return NextResponse.json({ entry: fromWaitlistRow(row.entry) });
  } catch {
    console.error("Waitlist update failed");
    return fail("Could not update the entry.", 500);
  }
}
