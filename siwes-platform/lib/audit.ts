import { query } from "./database";

/**
 * A record of who signed or changed what, and when (build order Stage 4).
 * Writes never block the action they describe: if the record can't be saved, the
 * failure is logged without details and the person's action still stands.
 */
export type AuditEvent = {
  actorUserId: string | null;
  actorEmail: string;
  institutionId?: string | null;
  action: string;
  targetType?: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
};

export async function recordAudit(event: AuditEvent): Promise<void> {
  try {
    await query(`
      insert into public.audit_events
        (actor_user_id, actor_email, institution_id, action, target_type, target_id, details)
      values ($1, $2, $3, $4, $5, $6, $7::jsonb)
    `, [
      event.actorUserId, event.actorEmail, event.institutionId ?? null, event.action,
      event.targetType ?? null, event.targetId ?? null, JSON.stringify(event.details ?? {}),
    ]);
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
    console.error("Audit record failed", event.action, code);
  }
}
