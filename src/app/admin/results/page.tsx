import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, EmptyState } from "@/components/ui";
import { PublishResultsButtons, ResultForm } from "@/components/admin/forms";
import { requireRole } from "@/lib/auth";
import { rolesWith } from "@/lib/rbac";
import {
  getAllResultsForTournament,
  getTournamentById,
  getTournamentParticipants,
  listTournaments,
} from "@/lib/queries";
import { formatDate, formatINR, modeLabel, tournamentStatusMeta } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Results admin" };

export default async function AdminResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ tournament?: string }>;
}) {
  await requireRole(rolesWith("manage_results"));
  const { tournament: tournamentId } = await searchParams;

  const tournaments = await listTournaments({ includeArchived: true, limit: 100, order: "date" });
  const selected = tournamentId ? await getTournamentById(tournamentId) : tournaments[0] ?? null;
  const participants = selected ? await getTournamentParticipants(selected.id) : [];
  const results = selected ? await getAllResultsForTournament(selected.id) : [];

  const confirmed = participants.filter((participant) => participant.status === "confirmed");
  const anyPublished = results.some((result) => result.published);

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Standings</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-white">Results manager</h1>
        <p className="mt-1 max-w-2xl text-sm text-steel-400">
          Enter kills, placement and placement points. Publishing rebuilds the public leaderboard from
          these verified numbers.
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr] xl:items-start">
        <section className="panel p-5">
          <h2 className="font-display text-base font-semibold text-white">Select tournament</h2>
          <div className="mt-3 max-h-[520px] space-y-1.5 overflow-y-auto pr-1">
            {tournaments.length === 0 ? (
              <EmptyState title="No tournaments" description="Create a tournament first." />
            ) : (
              tournaments.map((item) => (
                <Link
                  key={item.id}
                  href={`/admin/results?tournament=${item.id}`}
                  className={`block rounded-xl border px-3 py-2.5 transition ${
                    selected?.id === item.id
                      ? "border-ember-500/40 bg-ember-500/10"
                      : "border-white/[0.06] hover:border-white/20"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-[12.5px] font-medium text-white">{item.title}</p>
                    <Badge tone={tournamentStatusMeta[item.status].tone}>
                      {tournamentStatusMeta[item.status].label}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-[10px] text-steel-500">
                    {formatDate(item.match_date)} · {modeLabel(item.game_mode)} · {item.confirmed_count ?? 0} confirmed
                  </p>
                </Link>
              ))
            )}
          </div>
        </section>

        <div className="space-y-4">
          {selected ? (
            <>
              <section className="panel p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-white">{selected.title}</h2>
                    <p className="mt-0.5 text-[11px] text-steel-500">
                      {formatDate(selected.match_date)} · {formatINR(selected.prize_pool)} prize pool ·{" "}
                      {confirmed.length} confirmed entries
                    </p>
                  </div>
                  <PublishResultsButtons tournamentId={selected.id} published={anyPublished} />
                </div>

                <div className="mt-5 border-t border-white/[0.07] pt-5">
                  <ResultForm
                    tournamentId={selected.id}
                    participants={confirmed.map((participant) => ({
                      registration_id: participant.registration_id,
                      label: `${participant.team_name ?? participant.free_fire_name ?? participant.full_name}${
                        participant.team_tag ? ` [${participant.team_tag}]` : ""
                      }`,
                      insertion_status: participant.status,
                    }))}
                  />
                </div>
              </section>

              <section className="panel overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4">
                  <h2 className="font-display text-base font-semibold text-white">Entered results</h2>
                  <Badge tone={anyPublished ? "success" : "warning"}>
                    {anyPublished ? "Published" : "Draft"}
                  </Badge>
                </div>
                {results.length === 0 ? (
                  <p className="px-5 pb-6 text-sm text-steel-400">
                    No results entered. Add the first entry above.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] text-left text-sm">
                      <thead className="bg-white/[0.03] text-[10px] uppercase tracking-[0.14em] text-steel-500">
                        <tr>
                          <th className="px-4 py-2.5">Entry</th>
                          <th className="px-4 py-2.5 text-right">Kills</th>
                          <th className="px-4 py-2.5 text-right">Place</th>
                          <th className="px-4 py-2.5 text-right">PP</th>
                          <th className="px-4 py-2.5 text-right">Total</th>
                          <th className="px-4 py-2.5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {results.map((result) => (
                          <tr key={result.id} className="border-t border-white/[0.06]">
                            <td className="px-4 py-2.5 text-white">{result.display_name}</td>
                            <td className="px-4 py-2.5 text-right text-steel-300">{result.kills}</td>
                            <td className="px-4 py-2.5 text-right text-steel-300">{result.placement}</td>
                            <td className="px-4 py-2.5 text-right text-steel-300">{result.placement_points}</td>
                            <td className="px-4 py-2.5 text-right font-semibold text-ember-300">{result.total_points}</td>
                            <td className="px-4 py-2.5 text-right">
                              <Badge tone={result.published ? "success" : "neutral"}>
                                {result.published ? "Published" : "Draft"}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <div className="flex flex-wrap gap-2">
                <ButtonLink href={`/admin/matches/${selected.id}`} variant="secondary" size="sm">
                  Edit tournament & room
                </ButtonLink>
                <ButtonLink href={`/matches/${selected.slug}`} variant="ghost" size="sm" target="_blank">
                  Public page ↗
                </ButtonLink>
              </div>
            </>
          ) : (
            <EmptyState title="No tournament selected" description="Create a tournament to manage its results." />
          )}
        </div>
      </div>
    </div>
  );
}
