/**
 * Server-only WhatsApp Cloud API sender for supervisor review links.
 *
 * Not wired to a route yet: production needs the review_links table (db/schema.sql), a scheduled job
 * that calls issueWeeklyDigest/runReviewSchedule against the database, Meta business verification and
 * an approved utility template. The template is expected to look like:
 *
 *   name: siwit_weekly_review   category: UTILITY   language: en
 *   body: "Hello {{1}}, {{2}} student week(s) are waiting for your SIWIT review. The link expires {{3}}."
 *   button (URL, dynamic): https://app.siwit.com.ng/review/{{1}}
 *
 * The raw token travels only inside the button parameter; it is never logged or stored.
 */

export interface WhatsAppConfig {
  accessToken: string;
  phoneNumberId: string;
  graphVersion?: string;
  templateName?: string;
  fetchImpl?: typeof fetch;
}

export interface ReviewTemplateInput {
  to: string;
  supervisorFirstName: string;
  weekCount: number;
  expiresOn: string;
  token: string;
}

export function whatsAppConfigFromEnv(env: Record<string, string | undefined> = process.env): WhatsAppConfig | null {
  const accessToken = env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!accessToken || !phoneNumberId) return null;
  return { accessToken, phoneNumberId, graphVersion: env.WHATSAPP_GRAPH_VERSION?.trim() || undefined, templateName: env.WHATSAPP_REVIEW_TEMPLATE?.trim() || undefined };
}

export function buildReviewTemplatePayload(input: ReviewTemplateInput, templateName = "siwit_weekly_review") {
  if (!/^\+234[789][01]\d{8}$/.test(input.to)) throw new Error("Recipient must be a normalized Nigerian mobile number.");
  if (!/^[A-Za-z0-9_-]{43}$/.test(input.token)) throw new Error("Invalid review token.");
  if (!Number.isInteger(input.weekCount) || input.weekCount < 1) throw new Error("At least one week must be waiting.");
  return {
    messaging_product: "whatsapp",
    to: input.to.slice(1),
    type: "template",
    template: {
      name: templateName,
      language: { code: "en" },
      components: [
        { type: "body", parameters: [
          { type: "text", text: input.supervisorFirstName.slice(0, 60) || "Supervisor" },
          { type: "text", text: String(input.weekCount) },
          { type: "text", text: input.expiresOn },
        ] },
        { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: input.token }] },
      ],
    },
  };
}

export async function sendReviewTemplate(config: WhatsAppConfig, input: ReviewTemplateInput): Promise<{ ok: true; messageId: string } | { ok: false; error: string }> {
  const payload = buildReviewTemplatePayload(input, config.templateName);
  const url = `https://graph.facebook.com/${config.graphVersion ?? "v21.0"}/${encodeURIComponent(config.phoneNumberId)}/messages`;
  const response = await (config.fetchImpl ?? fetch)(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  let body: unknown = null;
  try { body = await response.json(); } catch { /* non-JSON error page */ }
  const messageId = (body as { messages?: { id?: string }[] } | null)?.messages?.[0]?.id;
  if (response.ok && messageId) return { ok: true, messageId };
  const detail = (body as { error?: { message?: string } } | null)?.error?.message;
  // Never echo the payload: it contains the review token.
  return { ok: false, error: `WhatsApp send failed (${response.status})${detail ? `: ${detail.slice(0, 200)}` : ""}` };
}
