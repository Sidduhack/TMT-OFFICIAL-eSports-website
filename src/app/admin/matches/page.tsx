import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink } from "@/components/ui";
import { TournamentForm, TournamentStatusForm } from "@/components/admin/forms";
import { ConfirmSubmit } from "@/components/client/confirm-submit";
import { archiveTournamentAction, deleteTournamentAction } from "@/app/actions/admin";
import { requireRole } from "@/lib/auth";
import { rolesWith } from "@/lib/rbac";
import { listAdminTournaments } from "@/lib/admin-queries";
import { formatDate, formatINR, formatMatchTime, modeLabel, tournamentStatusMeta } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tournaments admin" };

export default async function AdminMatchesPage() {
  const user = await requireRole(rolesWith("manage_tournaments"));
  const tournaments = await listAdminTournaments();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Operations</p>
          <h1 className="mt-2 font-display text-3xl font-bold text-white">Tournaments</h1>
          <p className="mt-1 text-sm text-steel-400">{tournaments.length} tournaments in the database</p>
        </div>
        <ButtonLink href="/admin/results" variant="secondary" size="sm">
          Results manager →
        </ButtonLink>
      </div>

      <details className="panel group p-5">
        <summary className="cursor-pointer list-none font-display text-base font-semibold text-white marker:hidden">
          + Create a new tournament
        </summary>
        <div className="mt-5 border-t border-white/[0.07] pt-5">
          <TournamentForm />
        </div>
      </details>

      <div className="overflow-hidden rounded-2xl border border-white/10">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead className="bg-white/[0.03] text-[10px] uppercase tracking-[0.14em] text-steel-500">
              <tr>
                <th className="px-4 py-3">Tournament</th>
                <th className="px-4 py-3">Schedule</th>
                <th className="px-4 py-3">Format</th>
                <th className="px-4 py-3 text-right">Slots</th>
                <th className="px-4 py-3 text-right">Entry / Prize</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {tournaments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-steel-400">
                    No tournaments yet. Create your first event above.
                  </td>
                </tr>
              ) : (
                tournaments.map((tournament) => (
                  <tr key={tournament.id} className="border-t border-white/[0.06] align-top">
                    <td className="px-4 py-3">
                      <Link href={`/admin/matches/${tournament.id}`} className="font-medium text-white hover:text-ember-300">
                        {tournament.title}
                      </Link>
                      <p className="mt-0.5 text-[10px] text-steel-500">
                        /{tournament.slug}
                        {tournament.archived_at ? " · archived" : ""}
                        {tournament.is_featured ? " · featured" : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-steel-300">
                      {formatDate(tournament.match_date)}
                      <p className="text-[10px] text-steel-500">{formatMatchTime(tournament.match_time)}</p>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-steel-300">{modeLabel(tournament.game_mode)}</td>
                    <td className="px-4 py-3 text-right text-[12px] text-steel-300">
                      {tournament.confirmed_count}/{tournament.max_slots}
                      {tournament.pending_count > 0 ? (
                        <p className="text-[10px] text-amber-300">{tournament.pending_count} pending</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-right text-[12px] text-steel-300">
                      {tournament.entry_fee === 0 ? "Free" : formatINR(tournament.entry_fee)}
                      <p className="text-[10px] text-ember-300">{formatINR(tournament.prize_pool)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={tournamentStatusMeta[tournament.status].tone}>
                        {tournamentStatusMeta[tournament.status].label}
                      </Badge>
                      <div className="mt-2">
                        <TournamentStatusForm tournamentId={tournament.id} status={tournament.status} />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <ButtonLink href={`/admin/matches/${tournament.id}`} size="sm" variant="secondary">
                          Edit
                        </ButtonLink>
                        {!tournament.archived_at ? (
                          <ConfirmSubmit
                            label="Archive"
                            title="Archive this tournament?"
                            description="Archived tournaments disappear from the public site but keep their registrations, results and payments."
                            confirmLabel="Archive"
                            action={archiveTournamentAction}
                            hiddenFields={{ tournamentId: tournament.id }}
                          />
                        ) : null}
                        {user.role === "super_admin" || user.role === "admin" ? (
                          <ConfirmSubmit
                            label="Delete"
                            title="Delete permanently?"
                            description="Only tournaments without live registrations can be deleted. This cannot be undone."
                            confirmLabel="Delete"
                            action={deleteTournamentAction}
                            hiddenFields={{ tournamentId: tournament.id }}
                          />
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
