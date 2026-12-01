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

async function writeAudit(input: AuditInput): Promise<void> {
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
}

/** Best-effort audit trail for non-critical workflows. */
export async function logAudit(input: AuditInput): Promise<void> {
  try {
    await writeAudit(input);
  } catch (error) {
    console.error("audit_log_failed", error);
  }
}

/** Required audit trail: propagates failures so sensitive actions cannot proceed silently. */
export async function logAuditRequired(input: AuditInput): Promise<void> {
  await writeAudit(input);
}
