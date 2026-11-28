import Link from "next/link";
import { Badge } from "@/components/ui";
import {
  availableSlots,
  formatDate,
  formatINR,
  formatMatchTime,
  modeLabel,
  tournamentStatusMeta,
} from "@/lib/format";
import type { TournamentWithCounts } from "@/lib/queries";
import { cn } from "@/lib/utils";

const FALLBACKS: Record<string, string> = {
  solo: "/images/tournament-solo.jpg",
  duo: "/images/tournament-squad.jpg",
  squad: "/images/tournament-squad.jpg",
};

export function TournamentCard({
  tournament,
  className,
  priority = false,
}: {
  tournament: TournamentWithCounts;
  className?: string;
  priority?: boolean;
}) {
  const meta = tournamentStatusMeta[tournament.status];
  const slots = availableSlots(tournament);
  const filled = Math.min(100, Math.round(((tournament.confirmed_count ?? 0) / tournament.max_slots) * 100));
  const image = tournament.banner_url || FALLBACKS[tournament.game_mode] || "/images/tournament-squad.jpg";

  return (
    <article
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-ink-850/80 card-hover",
        className
      )}
    >
      <Link href={`/matches/${tournament.slug}`} className="relative block aspect-[16/9] overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image}
          alt={`${tournament.title} banner`}
          loading={priority ? "eager" : "lazy"}
          className="h-full w-full object-cover opacity-85 transition duration-700 group-hover:scale-[1.04] group-hover:opacity-100"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-900 via-ink-900/25 to-transparent" />
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <Badge tone={meta.tone}>{meta.label}</Badge>
          <span className="rounded-full border border-white/15 bg-black/55 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white backdrop-blur">
            {modeLabel(tournament.game_mode)}
          </span>
        </div>
        <div className="absolute inset-x-4 bottom-3">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/60">
            {formatDate(tournament.match_date)} · {formatMatchTime(tournament.match_time)}
          </p>
          <h3 className="mt-1 line-clamp-2 font-display text-lg font-semibold leading-tight text-white">
            {tournament.title}
          </h3>
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-4 p-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-steel-500">Prize pool</p>
            <p className="font-display text-lg font-semibold text-white">{formatINR(tournament.prize_pool)}</p>
          </div>
          <div className="text-right">
            <p className="text-[9px] font-semibold uppercase tracking-[0.18em] text-steel-500">Entry</p>
            <p className={cn("font-display text-lg font-semibold", tournament.entry_fee === 0 ? "text-emerald-300" : "text-white")}>
              {tournament.entry_fee === 0 ? "Free" : formatINR(tournament.entry_fee)}
            </p>
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-steel-400">
            <span>
              {tournament.confirmed_count ?? 0}/{tournament.max_slots} slots
            </span>
            <span className={slots === 0 ? "text-ember-400" : ""}>{slots === 0 ? "Full" : `${slots} left`}</span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-ember-600 to-ember-400"
              style={{ width: `${Math.max(4, filled)}%` }}
            />
          </div>
        </div>

        <Link
          href={`/matches/${tournament.slug}`}
          className="mt-auto inline-flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5 text-[12px] font-semibold text-white transition group-hover:border-ember-500/40 group-hover:bg-ember-500/10"
        >
          View tournament
          <span className="text-ember-400">→</span>
        </Link>
      </div>
    </article>
  );
}
