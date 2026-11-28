import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, EmptyState, SectionHeading } from "@/components/ui";
import { TournamentCard } from "@/components/site/tournament-card";
import { listTournaments, type TournamentQuery } from "@/lib/queries";
import { formatDate, modeLabel, tournamentStatusMeta } from "@/lib/format";
import type { GameMode, TournamentStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tournaments" };

const FORMATS: Array<{ value: string; label: string }> = [
  { value: "", label: "All formats" },
  { value: "solo", label: "Solo" },
  { value: "duo", label: "Duo" },
  { value: "squad", label: "Squad" },
];

const STATUSES: Array<{ value: string; label: string }> = [
  { value: "", label: "All" },
  { value: "open", label: "Registration open" },
  { value: "live", label: "Live" },
  { value: "completed", label: "Completed" },
];

function buildQuery(base: Record<string, string>, patch: Record<string, string>) {
  const params = new URLSearchParams();
  const merged = { ...base, ...patch };
  for (const [key, value] of Object.entries(merged)) {
    if (value) params.set(key, value);
  }
  const query = params.toString();
  return query ? `/matches?${query}` : "/matches";
}

export default async function MatchesPage({
  searchParams,
}: {
  searchParams: Promise<{ format?: string; status?: string; q?: string }>;
}) {
  const params = await searchParams;
  const format = ["solo", "duo", "squad"].includes(params.format ?? "") ? (params.format as GameMode) : undefined;
  const status = ["open", "live", "completed"].includes(params.status ?? "") ? params.status : "";
  const search = (params.q ?? "").slice(0, 60);

  const statusMap: Record<string, TournamentStatus[]> = {
    open: ["registration_open", "upcoming", "full"],
    live: ["live"],
    completed: ["completed"],
  };

  const query: TournamentQuery = {
    mode: format,
    search: search || undefined,
    statuses: status ? statusMap[status] : ["live", "registration_open", "upcoming", "full"],
    order: status === "completed" ? "date" : "default",
    limit: 60,
  };

  const tournaments = await listTournaments(query);
  const completed = status === "completed" ? [] : await listTournaments({ statuses: ["completed"], limit: 6, order: "date" });
  const base: Record<string, string> = { format: params.format ?? "", status: status ?? "", q: search };

  return (
    <div className="container-tmt pt-28 sm:pt-32">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow">The bracket</p>
          <h1 className="mt-3 font-display text-4xl font-bold leading-[0.95] text-white sm:text-5xl">
            Free Fire <span className="ember-text">tournaments</span>
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-steel-400">
            Every TMT lobby: schedule, format, prize pool and slot availability. Registration closes
            before the match goes live.
          </p>
        </div>
        <ButtonLink href="/leaderboard" variant="secondary" size="sm">
          Leaderboard →
        </ButtonLink>
      </div>

      <div className="mt-8 flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.02] p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {FORMATS.map((item) => (
            <Link
              key={item.value || "all"}
              href={buildQuery(base, { format: item.value })}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-[12px] font-medium transition",
                (params.format ?? "") === item.value
                  ? "bg-ember-500 text-white"
                  : "border border-white/10 text-steel-300 hover:border-white/25 hover:text-white"
              )}
            >
              {item.label}
            </Link>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {STATUSES.map((item) => (
            <Link
              key={item.value || "all"}
              href={buildQuery(base, { status: item.value })}
              className={cn(
                "rounded-full px-3 py-1.5 text-[11px] font-medium transition",
                status === item.value ? "bg-white text-ink-900" : "text-steel-400 hover:text-white"
              )}
            >
              {item.label}
            </Link>
          ))}
        </div>
      </div>

      <form action="/matches" method="get" className="mt-4 flex gap-2">
        {format ? <input type="hidden" name="format" value={format} /> : null}
        {status ? <input type="hidden" name="status" value={status} /> : null}
        <input
          name="q"
          defaultValue={search}
          placeholder="Search tournament, map or title…"
          className="input-base h-11"
          aria-label="Search tournaments"
        />
        <button type="submit" className="shrink-0 rounded-xl bg-white/[0.06] px-5 text-sm font-medium text-white transition hover:bg-white/[0.12]">
          Search
        </button>
      </form>

      <div className="mt-8">
        <p className="text-[12px] text-steel-500">
          {tournaments.length} {tournaments.length === 1 ? "tournament" : "tournaments"} found
        </p>
        {tournaments.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No tournaments match these filters"
              description="Try clearing the search or switching formats. New lobbies open every week."
              action={
                <ButtonLink href="/matches" variant="secondary">
                  Clear filters
                </ButtonLink>
              }
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {tournaments.map((tournament, index) => (
              <TournamentCard key={tournament.id} tournament={tournament} priority={index < 3} />
            ))}
          </div>
        )}
      </div>

      {completed.length > 0 ? (
        <section className="mt-16">
          <SectionHeading eyebrow="Archive" title="Recent completed events" />
          <div className="mt-5 overflow-hidden rounded-2xl border border-white/10">
            <table className="w-full text-left text-sm">
              <thead className="bg-white/[0.03] text-[10px] uppercase tracking-[0.16em] text-steel-500">
                <tr>
                  <th className="px-4 py-3 font-semibold">Tournament</th>
                  <th className="hidden px-4 py-3 font-semibold sm:table-cell">Format</th>
                  <th className="hidden px-4 py-3 font-semibold sm:table-cell">Date</th>
                  <th className="px-4 py-3 text-right font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {completed.map((tournament) => (
                  <tr key={tournament.id} className="border-t border-white/[0.06] transition hover:bg-white/[0.03]">
                    <td className="px-4 py-3">
                      <Link href={`/matches/${tournament.slug}`} className="font-medium text-white hover:text-ember-300">
                        {tournament.title}
                      </Link>
                    </td>
                    <td className="hidden px-4 py-3 text-steel-400 sm:table-cell">{modeLabel(tournament.game_mode)}</td>
                    <td className="hidden px-4 py-3 text-steel-400 sm:table-cell">{formatDate(tournament.match_date)}</td>
                    <td className="px-4 py-3 text-right">
                      <Badge tone={tournamentStatusMeta[tournament.status].tone}>
                        {tournamentStatusMeta[tournament.status].label}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
