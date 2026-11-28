import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, SectionHeading } from "@/components/ui";
import { getLeaderboard, type LeaderboardPeriod } from "@/lib/queries";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Leaderboard" };

const TABS: Array<{ value: LeaderboardPeriod; label: string }> = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "all", label: "All-time" },
];

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const { period: periodRaw } = await searchParams;
  const period = (TABS.some((tab) => tab.value === periodRaw) ? periodRaw : "all") as LeaderboardPeriod;
  const entries = await getLeaderboard(period, 50);
  const podium = entries.slice(0, 3);

  return (
    <div className="container-tmt pt-28 sm:pt-32">
      <SectionHeading
        eyebrow="Rankings"
        title={
          <>
            The <span className="ember-text">leaderboard</span>
          </>
        }
        description="Every point here comes from a published tournament result. No sample data, no manual edits."
      />

      <div className="mt-8 flex flex-wrap items-center gap-2">
        {TABS.map((tab) => (
          <Link
            key={tab.value}
            href={`/leaderboard?period=${tab.value}`}
            className={cn(
              "rounded-full px-4 py-2 text-[12px] font-semibold transition",
              period === tab.value
                ? "bg-ember-500 text-white shadow-glow-sm"
                : "border border-white/10 bg-white/[0.02] text-steel-300 hover:border-white/25 hover:text-white"
            )}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {entries.length === 0 ? (
        <div className="mt-10">
          <EmptyState
            title="No ranked results for this period"
            description="Rankings are built from published match results. Play a TMT tournament and your points appear here once the admin publishes the final standings."
          />
        </div>
      ) : (
        <>
          <div className="mt-10 grid gap-3 sm:grid-cols-3">
            {podium.map((entry, index) => (
              <div
                key={entry.user_id}
                className={cn(
                  "relative overflow-hidden rounded-2xl border p-5",
                  index === 0
                    ? "border-ember-500/40 bg-gradient-to-br from-ember-700/25 to-ink-900"
                    : "border-white/10 bg-ink-850"
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-3xl font-bold text-white/20">#{index + 1}</span>
                  <span className="rounded-full border border-white/15 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.18em] text-steel-300">
                    {index === 0 ? "Leader" : index === 1 ? "Chaser" : "Rising"}
                  </span>
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-xl bg-white/[0.06] text-sm font-bold text-white">
                    {entry.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={entry.avatar_url} alt="" className="h-full w-full object-cover" />
                    ) : (
                      initials(entry.free_fire_name || entry.name)
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-display text-base font-semibold text-white">
                      {entry.free_fire_name || entry.name}
                    </p>
                    <p className="text-[11px] text-steel-500">{entry.events} events</p>
                  </div>
                </div>
                <div className="mt-4 flex items-end justify-between">
                  <p className="font-display text-2xl font-bold text-white">{entry.points}</p>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-steel-500">Points</p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 overflow-hidden rounded-2xl border border-white/10">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-white/[0.03] text-[10px] uppercase tracking-[0.16em] text-steel-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Rank</th>
                    <th className="px-4 py-3 font-semibold">Player</th>
                    <th className="px-4 py-3 font-semibold">State</th>
                    <th className="px-4 py-3 text-right font-semibold">Events</th>
                    <th className="px-4 py-3 text-right font-semibold">Kills</th>
                    <th className="px-4 py-3 text-right font-semibold">Best finish</th>
                    <th className="px-4 py-3 text-right font-semibold">Points</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry, index) => (
                    <tr key={entry.user_id} className="border-t border-white/[0.06] transition hover:bg-white/[0.03]">
                      <td className="px-4 py-3">
                        <span
                          className={cn(
                            "inline-flex h-7 min-w-7 items-center justify-center rounded-lg px-1.5 font-display text-[11px] font-bold",
                            index === 0
                              ? "bg-ember-500 text-white"
                              : index < 3
                                ? "bg-white/15 text-white"
                                : "bg-white/[0.05] text-steel-400"
                          )}
                        >
                          {index + 1}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-md bg-white/[0.06] text-[10px] font-bold text-white">
                            {entry.avatar_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={entry.avatar_url} alt="" className="h-full w-full object-cover" />
                            ) : (
                              initials(entry.free_fire_name || entry.name)
                            )}
                          </span>
                          <span className="font-medium text-white">{entry.free_fire_name || entry.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-steel-400">{entry.state || "—"}</td>
                      <td className="px-4 py-3 text-right text-steel-300">{entry.events}</td>
                      <td className="px-4 py-3 text-right text-steel-300">{entry.kills}</td>
                      <td className="px-4 py-3 text-right text-steel-300">
                        {entry.best_placement ? `#${entry.best_placement}` : "—"}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-ember-300">{entry.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
