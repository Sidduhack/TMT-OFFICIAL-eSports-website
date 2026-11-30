/**
 * cron-sweep — scheduled maintenance. Invoke every 15 minutes from Supabase
 * Cron (or an external scheduler) with the x-tmt-cron-key header.
 *
 * Nothing here is player-facing; every task is idempotent so an overlapping
 * run is harmless.
 */

import { HttpError, verifyCronRequest } from "../_shared/auth.ts";
import { clients } from "../_shared/clients.ts";
import { handle, json } from "../_shared/http.ts";
import { requireEnv } from "../_shared/env.ts";
import { writeAudit } from "../_shared/audit.ts";

type Counts = Record<string, number>;

Deno.serve(
  handle(async (req) => {
    await verifyCronRequest(req, requireEnv("TMT_CRON_KEY"));

    const db = clients();
    const counts: Counts = {};
    const nowIso = new Date().toISOString();

    // 1. Expired sessions.
    const sessions = await db.identity
      .from("sessions")
      .delete()
      .lt("expires_at", nowIso)
      .select("token_hash");
    counts.sessions_pruned = sessions.data?.length ?? 0;

    // 2. Expired password-reset tokens.
    const resets = await db.identity
      .from("password_reset_tokens")
      .delete()
      .lt("expires_at", new Date(Date.now() - 24 * 3600_000).toISOString())
      .select("id");
    counts.reset_tokens_pruned = resets.data?.length ?? 0;

    // 3. Registrations abandoned in pending_payment for 7+ days.
    const staleBefore = new Date(Date.now() - 7 * 24 * 3600_000).toISOString();
    const stale = await db.tournaments
      .from("tournament_registrations")
      .select("id")
      .eq("status", "pending_payment")
      .lt("created_at", staleBefore);

    if (stale.data && stale.data.length > 0) {
      const ids = stale.data.map((row: { id: string }) => row.id);
      const { error } = await db.tournaments
        .from("tournament_registrations")
        .update({ status: "cancelled", notes: "auto-cancelled: payment window expired" })
        .in("id", ids)
        .eq("status", "pending_payment");
      if (!error) counts.stale_registrations_cancelled = ids.length;
    } else {
      counts.stale_registrations_cancelled = 0;
    }

    // 4. Upcoming tournaments whose registration window is open.
    const opened = await db.tournaments
      .from("tournaments")
      .update({ status: "registration_open" })
      .eq("status", "upcoming")
      .gt("registration_deadline", nowIso)
      .select("id");
    counts.tournaments_opened = opened.data?.length ?? 0;

    // 5. Registration windows that have closed.
    const closed = await db.tournaments
      .from("tournaments")
      .update({ status: "full" })
      .eq("status", "registration_open")
      .lt("registration_deadline", nowIso)
      .select("id");
    counts.tournaments_closed = closed.data?.length ?? 0;

    // 6. Read notifications older than 90 days.
    const notes = await db.content
      .from("notifications")
      .delete()
      .not("read_at", "is", null)
      .lt("created_at", new Date(Date.now() - 90 * 24 * 3600_000).toISOString())
      .select("id");
    counts.notifications_pruned = notes.data?.length ?? 0;

    // 7. Counters and audit retention (database-side functions).
    const limits = await db.audit.rpc("prune_rate_limits");
    counts.rate_limits_pruned = typeof limits.data === "number" ? limits.data : 0;

    const auditRows = await db.audit.rpc("prune_audit_logs", { p_retain_days: 400 });
    counts.audit_rows_pruned = typeof auditRows.data === "number" ? auditRows.data : 0;

    if (Object.values(counts).some((n) => n > 0)) {
      await writeAudit({
        action: "system.cron_sweep",
        entityType: "system",
        meta: counts,
      });
    }

    return json({ ok: true, counts });
  }),
);
