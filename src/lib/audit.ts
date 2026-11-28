import { execute, newId, nowIso } from "./db";

type AuditInput = {
  actorId?: string | null;
  actorEmail?: string | null;
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  meta?: Record<string, unknown> | null;
  ip?: string | null;
};

/** Append-only trail for privileged and security-relevant actions. */
export async function logAudit(input: AuditInput): Promise<void> {
  try {
    await execute(
      `INSERT INTO audit_logs (id, actor_id, actor_email, action, entity_type, entity_id, meta, ip, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      newId(),
      input.actorId ?? null,
      input.actorEmail ?? null,
      input.action,
      input.entityType ?? null,
      input.entityId ?? null,
      input.meta ? JSON.stringify(input.meta).slice(0, 4000) : null,
      input.ip ?? null,
      nowIso()
    );
  } catch (error) {
    // Auditing must never break the user-facing workflow.
    console.error("audit_log_failed", error);
  }
}
