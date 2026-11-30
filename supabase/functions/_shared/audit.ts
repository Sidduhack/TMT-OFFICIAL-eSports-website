/**
 * Audit writes and outbound email, both best-effort: an audit failure must
 * never fail the player-facing operation, but it is always logged.
 */

import { clients } from "./clients.ts";
import { optionalEnv } from "./env.ts";

export type AuditEntry = {
  actorId?: string | null;
  actorEmail?: string | null;
  actorRole?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  meta?: Record<string, unknown>;
  ip?: string | null;
  userAgent?: string | null;
};

export async function writeAudit(entry: AuditEntry): Promise<void> {
  try {
    const { error } = await clients().audit.from("audit_logs").insert({
      actor_id: entry.actorId ?? null,
      actor_email: entry.actorEmail ?? null,
      actor_role: entry.actorRole ?? null,
      action: entry.action,
      entity_type: entry.entityType ?? null,
      entity_id: entry.entityId ?? null,
      meta: entry.meta ?? {},
      ip: entry.ip ?? null,
      user_agent: entry.userAgent ?? null,
    });
    if (error) console.error("[tmt-edge] audit insert failed", error.message);
  } catch (error) {
    console.error("[tmt-edge] audit unavailable", error);
  }
}

export type EmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

/** Sends through Resend when RESEND_API_KEY is configured. */
export async function sendEmail(input: EmailInput): Promise<boolean> {
  const key = optionalEnv("RESEND_API_KEY");
  const from = optionalEnv("EMAIL_FROM") ?? "TMT OFFICIAL <no-reply@tmtofficial.in>";
  if (!key) {
    console.warn("[tmt-edge] RESEND_API_KEY unset, email not sent:", input.subject);
    return false;
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: input.subject,
      html: input.html,
      text: input.text,
    }),
  });

  if (!res.ok) {
    console.error("[tmt-edge] resend failed", res.status, await res.text());
    return false;
  }
  return true;
}
