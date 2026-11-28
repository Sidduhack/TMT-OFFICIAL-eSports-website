import type { Metadata } from "next";
import Link from "next/link";
import { Alert, Badge, ButtonLink, EmptyState, SectionHeading, StatCard } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { getMyRegistrations, getNotifications, getPlayerPerformance } from "@/lib/queries";
import {
  formatDate,
  formatMatchTime,
  modeLabel,
  registrationStatusMeta,
  relativeTime,
} from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ denied?: string }>;
}) {
  const user = await requireUser();
  const [registrations, performance, notifications] = await Promise.all([
    getMyRegistrations(user.id),
    getPlayerPerformance(user.id),
    getNotifications(user.id, 5),
  ]);
  const { denied } = await searchParams;

  const active = registrations.filter((r) => r.status === "confirmed" && r.tournament_status !== "completed");
  const pending = registrations.filter((r) => r.status === "pending_payment" || r.status === "under_review");
  const next = active[0] ?? null;

  return (
    <div className="container-tmt pt-28 sm:pt-32">
      {denied ? (
        <div className="mb-6">
          <Alert tone="warning">That area is restricted to TMT administrators.</Alert>
        </div>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="eyebrow">Player console</p>
          <h1 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">
            Welcome back, <span className="ember-text">{user.freeFireName || user.fullName}</span>
          </h1>
          <p className="mt-2 text-sm text-steel-400">
            {user.freeFireName ? `IGN ${user.freeFireName}` : "Add your Free Fire IGN"}
            {" · "}
            {user.freeFireUid ? `UID ${user.freeFireUid}` : "UID missing"}
          </p>
        </div>
        <div className="flex gap-2">
          <ButtonLink href="/matches" size="sm">
            Find a tournament
          </ButtonLink>
          <ButtonLink href="/profile" variant="secondary" size="sm">
            Edit profile
          </ButtonLink>
        </div>
      </div>

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Matches played" value={performance.totals.matches} hint="Published results" />
        <StatCard label="Total kills" value={performance.totals.kills} hint="Across all events" />
        <StatCard label="Leaderboard points" value={performance.totals.points} hint="Verified finishes" />
        <StatCard
          label="Best finish"
          value={performance.totals.best ? `#${performance.totals.best}` : "—"}
          hint={active.length > 0 ? `${active.length} upcoming slot(s)` : "No upcoming slots"}
        />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.35fr_0.65fr] lg:items-start">
        <div className="space-y-5">
          <section className="panel p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-lg font-semibold text-white">Next match</h2>
              <Link href="/my-matches" className="text-[12px] text-ember-300 hover:text-ember-200">
                All matches →
              </Link>
            </div>
            {next ? (
              <div className="mt-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.18em] text-steel-500">
                      {modeLabel(next.game_mode)} · {formatDate(next.match_date)} · {formatMatchTime(next.match_time)}
                    </p>
                    <p className="mt-1 font-display text-base font-semibold text-white">{next.title}</p>
                    {next.team_name ? <p className="text-[11px] text-steel-400">Team: {next.team_name}</p> : null}
                  </div>
                  <div className="flex gap-2">
                    <ButtonLink href={`/matches/${next.slug}`} size="sm" variant="secondary">
                      Details
                    </ButtonLink>
                    {next.room_ready > 0 ? (
                      <ButtonLink href={`/room/${next.tournament_id}`} size="sm">
                        Match room
                      </ButtonLink>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4">
                <EmptyState
                  title="No upcoming matches"
                  description="Register for a tournament and your next lobby appears here."
                  action={<ButtonLink href="/matches" size="sm">Browse tournaments</ButtonLink>}
                />
              </div>
            )}
          </section>

          {pending.length > 0 ? (
            <section className="panel p-6">
              <h2 className="font-display text-lg font-semibold text-white">Awaiting action</h2>
              <div className="mt-3 space-y-2">
                {pending.map((registration) => (
                  <div
                    key={registration.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-amber-400/[0.04] px-4 py-3"
                  >
                    <div>
                      <p className="text-[13px] font-medium text-white">{registration.title}</p>
                      <p className="text-[11px] text-steel-400">
                        {registrationStatusMeta[registration.status].label} ·{" "}
                        {formatDate(registration.match_date)}
                      </p>
                    </div>
                    <ButtonLink href={`/matches/${registration.slug}`} size="sm" variant="secondary">
                      Complete payment
                    </ButtonLink>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <section className="panel p-6">
            <h2 className="font-display text-lg font-semibold text-white">Performance</h2>
            {performance.results.length === 0 ? (
              <p className="mt-3 text-sm text-steel-400">
                No published results yet. Your kills, placements and points appear here after your first
                verified match.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="text-[10px] uppercase tracking-[0.14em] text-steel-500">
                    <tr>
                      <th className="py-2 pr-3">Tournament</th>
                      <th className="py-2 pr-3 text-right">Kills</th>
                      <th className="py-2 pr-3 text-right">Place</th>
                      <th className="py-2 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {performance.results.slice(0, 6).map((result) => (
                      <tr key={result.id} className="border-t border-white/[0.06]">
                        <td className="py-2.5 pr-3">
                          <p className="text-[13px] text-white">{result.tournament_title}</p>
                          <p className="text-[10px] text-steel-500">{formatDate(result.match_date)}</p>
                        </td>
                        <td className="py-2.5 pr-3 text-right text-steel-300">{result.kills}</td>
                        <td className="py-2.5 pr-3 text-right text-steel-300">{result.placement || "—"}</td>
                        <td className="py-2.5 text-right font-semibold text-ember-300">{result.total_points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        <div className="space-y-5">
          <section className="panel p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">Notifications</h2>
              <Link href="/notifications" className="text-[11px] text-ember-300 hover:text-ember-200">
                View all
              </Link>
            </div>
            {notifications.length === 0 ? (
              <p className="mt-3 text-[13px] text-steel-400">You are all caught up.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {notifications.map((notification) => (
                  <li key={notification.id} className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[12px] font-medium text-white">{notification.title}</p>
                      {!notification.read_at ? <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-ember-500" /> : null}
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-steel-400">{notification.body}</p>
                    <p className="mt-1 text-[10px] text-steel-600">{relativeTime(notification.created_at)}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel p-5">
            <h2 className="font-display text-base font-semibold text-white">Quick links</h2>
            <div className="mt-3 grid gap-2">
              {[
                { href: "/my-matches", label: "My matches" },
                { href: "/team", label: "Team hub" },
                { href: "/leaderboard", label: "Leaderboard" },
                { href: "/profile", label: "Profile settings" },
              ].map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="flex items-center justify-between rounded-lg border border-white/[0.07] px-3 py-2.5 text-[12px] text-steel-300 transition hover:border-ember-500/30 hover:text-white"
                >
                  {link.label}
                  <span className="text-steel-600">→</span>
                </Link>
              ))}
            </div>
          </section>

          <div className="panel p-5">
            <p className="eyebrow">Account</p>
            <div className="mt-3 flex items-center gap-2">
              <Badge tone={user.status === "active" ? "success" : "danger"}>{user.status}</Badge>
              <Badge tone="neutral">{user.role.replace(/_/g, " ")}</Badge>
            </div>
            <p className="mt-3 text-[11px] text-steel-500">{user.email}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
