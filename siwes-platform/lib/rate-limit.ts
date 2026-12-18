import { createHash } from "node:crypto";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { query } from "./database";

/**
 * Limits on how often one person (or one network address, for public forms) can
 * repeat an action (build order Stage 4). Counts live in Postgres so they hold
 * across every server instance; no extra service is needed.
 *
 * Keys are hashed before they are stored, so the table never holds an email
 * address, an account ID or a network address.
 */
export type RateLimit = { name: string; max: number; windowSeconds: number; message: string };

const TRY_LATER = "Too many tries. Please wait a few minutes and try again.";

export const LIMITS = {
  /** Entering a supervision code: 8 characters from 31, so 20 tries per 15 minutes makes guessing hopeless. */
  supervisionCode: { name: "supervision_code", max: 20, windowSeconds: 15 * 60, message: TRY_LATER },
  issueCode: { name: "issue_code", max: 10, windowSeconds: 60 * 60, message: "You've created a lot of codes in the last hour. Please wait and try again." },
  logbookWrite: { name: "logbook_write", max: 200, windowSeconds: 60 * 60, message: TRY_LATER },
  rosterChange: { name: "roster_change", max: 60, windowSeconds: 60 * 60, message: TRY_LATER },
  schoolRegistration: { name: "school_registration", max: 5, windowSeconds: 24 * 60 * 60, message: "Too many school registrations from this account today. Contact SIWIT if you need help." },
  businessRegistration: { name: "business_registration", max: 5, windowSeconds: 24 * 60 * 60, message: "Too many business registrations from this account today. Contact SIWIT if you need help." },
  businessChange: { name: "business_change", max: 60, windowSeconds: 60 * 60, message: TRY_LATER },
  waitlist: { name: "waitlist", max: 5, windowSeconds: 60 * 60, message: "Too many sign-ups from this network in the last hour. Please try again later." },
} satisfies Record<string, RateLimit>;

export type RateResult = { allowed: boolean; retryAfter: number };

export function bucketFor(limit: RateLimit, key: string): string {
  return `${limit.name}:${createHash("sha256").update(key.trim().toLowerCase()).digest("hex")}`;
}

/** The caller's network address as Vercel reports it, or "unknown". */
export function clientAddress(req: NextRequest): string {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "unknown";
}

/**
 * Counts one attempt and says whether it is allowed. If the count can't be
 * stored, the attempt is allowed and the failure is logged: the action itself
 * still has all of its own checks, and a database hiccup shouldn't lock
 * everyone out.
 */
export async function hit(limit: RateLimit, key: string): Promise<RateResult> {
  try {
    const [row] = await query<{ hits: number; retry_after: number }>(`
      insert into public.rate_limits (bucket, window_start, hits)
      values ($1, to_timestamp(floor(extract(epoch from now()) / $2) * $2), 1)
      on conflict (bucket, window_start) do update set hits = public.rate_limits.hits + 1
      returning hits, greatest(1, ceil(extract(epoch from (window_start + make_interval(secs => $2) - now()))))::int as retry_after
    `, [bucketFor(limit, key), limit.windowSeconds]);
    if (Math.random() < 0.01) {
      void query("delete from public.rate_limits where window_start < now() - interval '2 days'").catch(() => undefined);
    }
    if (typeof row?.hits !== "number") return { allowed: true, retryAfter: 0 };
    return { allowed: row.hits <= limit.max, retryAfter: row.retry_after };
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    console.error("Rate limit check failed", limit.name, code);
    return { allowed: true, retryAfter: 0 };
  }
}

/** Returns a 429 response when the attempt is over the limit, or null to carry on. */
export async function limited(limit: RateLimit, key: string): Promise<NextResponse | null> {
  const result = await hit(limit, key);
  if (result.allowed) return null;
  return NextResponse.json(
    { error: limit.message, retryAfter: result.retryAfter },
    { status: 429, headers: { "Retry-After": String(result.retryAfter) } },
  );
}
