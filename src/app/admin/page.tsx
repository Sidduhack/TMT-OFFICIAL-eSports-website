import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, EmptyState, StatCard } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { can, rolesWith } from "@/lib/rbac";
import {
  getAdminStats,
  listAllRegistrationsForAdmin,
  listAuditLogs,
  listContactMessages,
  listPayments,
} from "@/lib/admin-queries";
import { formatDateTime, formatINR, paymentStatusMeta, registrationStatusMeta, relativeTime } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin overview" };

export default async function AdminOverviewPage() {
  const user = await requireRole(["super_admin", "admin", "tournament_manager", "payment_manager"]);
  const [stats, pendingPayments, registrations, audit, contacts] = await Promise.all([
    getAdminStats(),
    can(user.role, "manage_payments") ? listPayments("under_review", 5) : Promise.resolve([]),
    listAllRegistrationsForAdmin(8),
    can(user.role, "view_audit") ? listAuditLogs(undefined, 8) : Promise.resolve([]),
    listContactMessages(),
  ]);

  const unhandled = contacts.filter((message) => !message.handled);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Control room</p>
          <h1 className="mt-2 font-display text-3xl font-bold text-white">Overview</h1>
          <p className="mt-1 text-sm text-steel-400">
            Signed in as {user.fullName} · {user.role.replace(/_/g, " ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can(user.role, "manage_tournaments") ? (
            <ButtonLink href="/admin/matches" size="sm">
              Manage tournaments
            </ButtonLink>
          ) : null}
          {can(user.role, "manage_payments") ? (
            <ButtonLink href="/admin/payments" variant="secondary" size="sm">
              Review payments
            </ButtonLink>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total players" value={stats.players} hint={`${stats.teams} teams registered`} />
        <StatCard label="Tournaments" value={stats.tournaments} hint={`${stats.active_tournaments} active`} />
        <StatCard
          label="Pending payments"
          value={stats.pending_payments}
          hint={formatINR(stats.revenue_verified) + " verified"}
        />
        <StatCard
          label="Pending registrations"
          value={stats.pending_registrations}
          hint={`${stats.completed_matches} matches completed`}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
        <section className="panel p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">Payments awaiting review</h2>
            <Link href="/admin/payments" className="text-[11px] text-ember-300 hover:text-ember-200">
              Open queue →
            </Link>
          </div>
          {pendingPayments.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-sm text-steel-400">
              No payments waiting. Every submitted proof has been reviewed.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {pendingPayments.map((payment) => (
                <div key={payment.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-white">{payment.player_name}</p>
                    <p className="truncate text-[11px] text-steel-500">
                      {payment.tournament_title} · ref {payment.reference}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-display text-sm font-semibold text-white">{formatINR(payment.amount)}</span>
                    <Badge tone={paymentStatusMeta[payment.status].tone}>{paymentStatusMeta[payment.status].label}</Badge>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">Latest registrations</h2>
            <span className="text-[11px] text-steel-500">{registrations.length}</span>
          </div>
          {registrations.length === 0 ? (
            <p className="mt-4 text-sm text-steel-400">No registrations yet.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {registrations.slice(0, 6).map((registration) => (
                <li key={registration.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-[12px] text-white">{registration.player_name}</p>
                    <p className="truncate text-[10px] text-steel-500">{registration.tournament_title}</p>
                  </div>
                  <Badge tone={registrationStatusMeta[registration.status as keyof typeof registrationStatusMeta]?.tone ?? "neutral"}>
                    {registration.status.replace(/_/g, " ")}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        {can(user.role, "view_audit") ? (
          <section className="panel p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">Audit trail</h2>
              <Link href="/admin/audit-logs" className="text-[11px] text-ember-300 hover:text-ember-200">
                All logs →
              </Link>
            </div>
            {audit.length === 0 ? (
              <p className="mt-3 text-sm text-steel-400">No audited actions yet.</p>
            ) : (
              <ul className="mt-3 space-y-1.5">
                {audit.map((log) => (
                  <li key={log.id} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-[11px] hover:bg-white/[0.03]">
                    <span className="truncate text-steel-300">
                      <span className="text-white">{log.action.replace(/_/g, " ")}</span>
                      {log.actor_email ? <span className="text-steel-500"> · {log.actor_email}</span> : null}
                    </span>
                    <span className="shrink-0 text-steel-600">{relativeTime(log.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : null}

        <section className="panel p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">Support inbox</h2>
            <span className="text-[11px] text-steel-500">{unhandled.length} unhandled</span>
          </div>
          {contacts.length === 0 ? (
            <div className="mt-3">
              <EmptyState title="No messages" description="Contact form submissions appear here." />
            </div>
          ) : (
            <ul className="mt-3 space-y-2">
              {contacts.slice(0, 4).map((message) => (
                <li key={message.id} className="rounded-lg border border-white/[0.06] px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-[12px] font-medium text-white">{message.subject}</p>
                    {message.handled ? <Badge tone="success">Handled</Badge> : <Badge tone="warning">Open</Badge>}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-steel-400">{message.message}</p>
                  <p className="mt-1 text-[10px] text-steel-600">
                    {message.name} · {formatDateTime(message.created_at)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="text-[11px] text-steel-600">
        Roles with access: {rolesWith("manage_tournaments").join(", ")}. All privileged actions are written
        to the audit log with actor, IP and timestamp.
      </p>
    </div>
  );
}
