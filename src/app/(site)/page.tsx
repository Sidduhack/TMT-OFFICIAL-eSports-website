import Link from "next/link";
import { Badge, ButtonLink, EmptyState, SectionHeading } from "@/components/ui";
import { Hero } from "@/components/site/hero";
import { TournamentCard } from "@/components/site/tournament-card";
import { Countdown } from "@/components/site/countdown";
import {
  getActiveBanners,
  getActiveSponsors,
  getActiveVideos,
  getLeaderboard,
  getPlatformStats,
  getRecentResults,
  listTournaments,
} from "@/lib/queries";
import { getSettings, SETTING_KEYS } from "@/lib/settings";
import { formatDate, formatINR, formatMatchTime, modeLabel, relativeTime, tournamentStatusMeta } from "@/lib/format";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [
    stats,
    featured,
    liveRaw,
    upcoming,
    openAll,
    results,
    leaders,
    videos,
    sponsors,
    banners,
    settings,
  ] = await Promise.all([
    getPlatformStats(),
    listTournaments({ statuses: ["registration_open", "upcoming", "full"], order: "date", limit: 1 }),
    listTournaments({ statuses: ["live"], limit: 3 }),
    listTournaments({ statuses: ["registration_open", "upcoming", "full"], order: "date", limit: 6 }),
    listTournaments({ statuses: ["registration_open", "upcoming"], includeArchived: true, limit: 100 }),
    getRecentResults(5),
    getLeaderboard("all", 5),
    getActiveVideos(),
    getActiveSponsors(),
    getActiveBanners(),
    getSettings(),
  ]);

  const heroTournament = featured[0] ?? null;
  const live = liveRaw.length > 0 ? liveRaw : [];
  const counts = {
    solo: openAll.filter((t) => t.game_mode === "solo").length,
    duo: openAll.filter((t) => t.game_mode === "duo").length,
    squad: openAll.filter((t) => t.game_mode === "squad").length,
  };

  return (
    <div className="relative">
      <Hero
        featured={heroTournament}
        stats={{ players: stats.players, prize_pool: stats.prize_pool, tournaments: stats.tournaments }}
      />

      {/* categories */}
      <section className="container-tmt -mt-6 lg:mt-4">
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { mode: "solo", label: "Solo", copy: "One player. One chance.", count: counts.solo, image: "/images/tournament-solo.jpg" },
            { mode: "duo", label: "Duo", copy: "Two names, one clutch.", count: counts.duo, image: "/images/tournament-squad.jpg" },
            { mode: "squad", label: "Squad", copy: "Four players. Full send.", count: counts.squad, image: "/images/tournament-squad.jpg" },
          ].map((category) => (
            <Link
              key={category.mode}
              href={`/matches?format=${category.mode}`}
              className="group relative overflow-hidden rounded-2xl border border-white/10 bg-ink-850"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={category.image}
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-30 transition duration-700 group-hover:scale-105 group-hover:opacity-45"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/80 to-transparent" />
              <div className="relative flex items-center justify-between p-5">
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-[0.24em] text-ember-400">
                    {category.count} open
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold text-white">{category.label}</p>
                  <p className="text-[12px] text-steel-400">{category.copy}</p>
                </div>
                <span className="text-xl text-white/40 transition group-hover:translate-x-1 group-hover:text-ember-400">→</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* admin-managed campaign banner */}
      {banners[0] ? (
        <section className="container-tmt mt-4">
          <div className="relative overflow-hidden rounded-3xl border border-white/10">
            {banners[0].image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={banners[0].image_url}
                alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-40"
              />
            ) : null}
            <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/85 to-ink-950/35" />
            <div className="relative flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
              <div>
                {banners[0].badge ? (
                  <p className="text-[9px] font-semibold uppercase tracking-[0.28em] text-ember-400">
                    {banners[0].badge}
                  </p>
                ) : null}
                <h2 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
                  {banners[0].title}
                </h2>
                {banners[0].subtitle ? (
                  <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-steel-300">{banners[0].subtitle}</p>
                ) : null}
              </div>
              {banners[0].cta_label && banners[0].cta_href ? (
                <ButtonLink href={banners[0].cta_href} size="md" className="shrink-0">
                  {banners[0].cta_label}
                </ButtonLink>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {/* live */}
      {live.length > 0 ? (
        <section className="container-tmt mt-20">
          <SectionHeading
            eyebrow="Happening now"
            title={
              <span className="flex items-center gap-3">
                Live tournaments
                <Badge tone="live">Live</Badge>
              </span>
            }
            description="Lobbies are open. Room credentials are visible to confirmed participants only."
            action={<ButtonLink href="/matches" variant="secondary" size="sm">All matches</ButtonLink>}
          />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {live.map((tournament) => (
              <TournamentCard key={tournament.id} tournament={tournament} priority />
            ))}
          </div>
        </section>
      ) : null}

      {/* upcoming */}
      <section className="container-tmt mt-20" id="upcoming">
        <SectionHeading
          eyebrow="The schedule"
          title="Upcoming tournaments"
          description="Slots are limited and fill fast. Registration closes before the lobby goes live."
          action={
            <ButtonLink href="/matches" variant="secondary" size="sm">
              Browse all tournaments
            </ButtonLink>
          }
        />
        {upcoming.length === 0 ? (
          <div className="mt-8">
            <EmptyState
              title="No tournaments scheduled yet"
              description="New Free Fire events are published every week. Create an account to get notified the moment slots open."
              action={<ButtonLink href="/register">Create player account</ButtonLink>}
            />
          </div>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {upcoming.map((tournament, index) => (
              <TournamentCard key={tournament.id} tournament={tournament} priority={index === 0} />
            ))}
          </div>
        )}
      </section>

      {/* featured */}
      {featured[0] ? (
        <section className="container-tmt mt-20">
          <div className="relative overflow-hidden rounded-3xl border border-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={featured[0].banner_url || "/images/tournament-squad.jpg"}
              alt={`${featured[0].title} feature banner`}
              className="absolute inset-0 h-full w-full object-cover opacity-35"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/92 to-ink-950/40" />
            <div className="relative grid gap-8 p-6 sm:p-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={tournamentStatusMeta[featured[0].status].tone}>
                    {tournamentStatusMeta[featured[0].status].label}
                  </Badge>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-steel-400">
                    Featured · {modeLabel(featured[0].game_mode)}
                  </span>
                </div>
                <h2 className="mt-4 max-w-xl font-display text-3xl font-bold leading-tight text-white sm:text-4xl">
                  {featured[0].title}
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-steel-300 line-clamp-3">
                  {featured[0].description}
                </p>
                <div className="mt-6 flex flex-wrap items-center gap-6">
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.2em] text-steel-500">Prize pool</p>
                    <p className="font-display text-2xl font-semibold text-white">{formatINR(featured[0].prize_pool)}</p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.2em] text-steel-500">Entry</p>
                    <p className="font-display text-2xl font-semibold text-white">
                      {featured[0].entry_fee === 0 ? "Free" : formatINR(featured[0].entry_fee)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.2em] text-steel-500">Lobby</p>
                    <p className="font-display text-sm font-semibold text-white">
                      {formatDate(featured[0].match_date)} · {formatMatchTime(featured[0].match_time)}
                    </p>
                  </div>
                </div>
                <div className="mt-7 flex flex-wrap gap-3">
                  <ButtonLink href={`/matches/${featured[0].slug}`}>Register now</ButtonLink>
                  <ButtonLink href="/leaderboard" variant="secondary">
                    View standings
                  </ButtonLink>
                </div>
              </div>
              <div className="glass rounded-2xl p-6">
                <p className="eyebrow">Registration closes in</p>
                <div className="mt-3">
                  <Countdown target={featured[0].registration_deadline} />
                </div>
                <div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-[12px] text-steel-400">
                  <div className="flex justify-between">
                    <span>Format</span>
                    <span className="text-white">{modeLabel(featured[0].game_mode)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Map</span>
                    <span className="text-white">{featured[0].map_selection || "As announced"}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Slots</span>
                    <span className="text-white">
                      {featured[0].confirmed_count ?? 0}/{featured[0].max_slots}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* how to participate */}
      <section className="container-tmt mt-20">
        <SectionHeading
          eyebrow="Path to the lobby"
          title="How to participate"
          description="Four steps from creating an account to dropping into a verified TMT lobby."
        />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { step: "01", title: "Create your account", copy: "Register with your email and link your Free Fire name and UID." },
            { step: "02", title: "Pick a tournament", copy: "Filter by solo, duo or squad. Check schedule, prize pool and rules." },
            { step: "03", title: "Lock your slot", copy: "Free entry confirms instantly. Paid entry confirms after payment verification." },
            { step: "04", title: "Enter the room", copy: "Room ID and password unlock for confirmed players before the match." },
          ].map((item) => (
            <div key={item.step} className="panel relative overflow-hidden p-6">
              <span className="font-display text-4xl font-bold text-white/10">{item.step}</span>
              <p className="mt-3 font-display text-base font-semibold text-white">{item.title}</p>
              <p className="mt-2 text-[13px] leading-relaxed text-steel-400">{item.copy}</p>
            </div>
          ))}
        </div>
      </section>

      {/* results + leaderboard */}
      <section className="container-tmt mt-20">
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="panel p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="eyebrow">Verified</p>
                <h2 className="mt-2 font-display text-2xl font-semibold text-white">Recent match results</h2>
              </div>
              <Link href="/leaderboard" className="text-[12px] font-medium text-ember-300 hover:text-ember-200">
                Leaderboard →
              </Link>
            </div>
            {results.length === 0 ? (
              <p className="mt-6 rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-steel-400">
                Results appear here as soon as an administrator publishes them.
              </p>
            ) : (
              <div className="mt-5 space-y-3">
                {results.map((result) => (
                  <div key={result.id} className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">{result.display_name}</p>
                      <p className="mt-0.5 truncate text-[11px] text-steel-500">
                        {result.tournament_title} · {formatDate(result.match_date)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-4 text-right">
                      <div>
                        <p className="font-display text-sm font-semibold text-white">{result.kills}</p>
                        <p className="text-[9px] uppercase tracking-[0.14em] text-steel-500">Kills</p>
                      </div>
                      <div>
                        <p className="font-display text-sm font-semibold text-white">#{result.placement || "—"}</p>
                        <p className="text-[9px] uppercase tracking-[0.14em] text-steel-500">Place</p>
                      </div>
                      <div>
                        <p className="font-display text-sm font-semibold text-ember-300">{result.total_points}</p>
                        <p className="text-[9px] uppercase tracking-[0.14em] text-steel-500">Pts</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="panel p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="eyebrow">All-time</p>
                <h2 className="mt-2 font-display text-2xl font-semibold text-white">Leaderboard preview</h2>
              </div>
              <Link href="/leaderboard" className="text-[12px] font-medium text-ember-300 hover:text-ember-200">
                Full rankings →
              </Link>
            </div>
            {leaders.length === 0 ? (
              <p className="mt-6 rounded-xl border border-dashed border-white/10 p-6 text-center text-sm text-steel-400">
                Rankings unlock after the first verified match. Your points come from published results only.
              </p>
            ) : (
              <ol className="mt-5 space-y-2">
                {leaders.map((entry, index) => (
                  <li key={entry.user_id} className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
                    <span
                      className={cn(
                        "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-display text-[12px] font-bold",
                        index === 0
                          ? "bg-ember-500 text-white"
                          : index === 1
                            ? "bg-white/20 text-white"
                            : index === 2
                              ? "bg-amber-700/60 text-amber-100"
                              : "bg-white/[0.06] text-steel-400"
                      )}
                    >
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-white">
                        {entry.free_fire_name || entry.name}
                      </p>
                      <p className="text-[11px] text-steel-500">
                        {entry.events} events · {entry.kills} kills
                      </p>
                    </div>
                    <span className="font-display text-sm font-semibold text-ember-300">{entry.points} pts</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </section>

      {/* youtube */}
      <section className="container-tmt mt-20">
        <SectionHeading
          eyebrow="Watch the movement"
          title="TMT on YouTube"
          description="Match highlights, roster reveals and the moments that built the org."
          action={
            <ButtonLink
              href={settings[SETTING_KEYS.youtubeMain]}
              variant="secondary"
              size="sm"
              target="_blank"
              rel="noopener noreferrer"
            >
              Subscribe
            </ButtonLink>
          }
        />
        {videos.length === 0 ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {[
              { href: settings[SETTING_KEYS.youtubeMain], label: "@tmt_official-y2x", copy: "Main channel — series, vlogs and tournament recaps." },
              { href: settings[SETTING_KEYS.youtubeAlt], label: "@TMTOFFICIAL", copy: "Highlights, shorts and community clips." },
            ].map((channel) => (
              <a
                key={channel.href}
                href={channel.href}
                target="_blank"
                rel="noopener noreferrer"
                className="card-hover group rounded-2xl border border-white/10 bg-ink-850 p-6"
              >
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-ember-400">YouTube</p>
                <p className="mt-3 font-display text-lg font-semibold text-white">{channel.label}</p>
                <p className="mt-1 text-[13px] text-steel-400">{channel.copy}</p>
                <p className="mt-5 text-[12px] font-medium text-steel-300 group-hover:text-white">Open channel →</p>
              </a>
            ))}
          </div>
        ) : (
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((video) => (
              <a
                key={video.id}
                href={`https://www.youtube.com/watch?v=${video.youtube_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="group overflow-hidden rounded-2xl border border-white/10 bg-ink-850 card-hover"
              >
                <div className="relative aspect-video overflow-hidden bg-black">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`https://i.ytimg.com/vi/${video.youtube_id}/hqdefault.jpg`}
                    alt={video.title}
                    loading="lazy"
                    className="h-full w-full object-cover opacity-85 transition duration-700 group-hover:scale-105 group-hover:opacity-100"
                  />
                  <div className="absolute inset-0 flex items-center justify-center bg-black/25">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/30 bg-black/50 text-white transition group-hover:border-ember-500 group-hover:bg-ember-500">
                      ▶
                    </span>
                  </div>
                </div>
                <div className="p-4">
                  <p className="line-clamp-2 font-display text-[15px] font-semibold text-white">{video.title}</p>
                  <p className="mt-1 text-[11px] text-steel-500">TMT OFFICIAL · YouTube</p>
                </div>
              </a>
            ))}
          </div>
        )}
      </section>

      {/* community */}
      <section className="container-tmt mt-20">
        <div className="relative overflow-hidden rounded-3xl border border-white/10">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/community.jpg" alt="TMT OFFICIAL community" className="absolute inset-0 h-full w-full object-cover opacity-30" />
          <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/88 to-ink-950/45" />
          <div className="relative grid gap-6 p-7 sm:p-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
            <div>
              <p className="eyebrow">The backbone</p>
              <h2 className="mt-3 max-w-xl font-display text-3xl font-bold leading-tight text-white sm:text-4xl">
                Built with the community, not for it.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-steel-300">
                TMT OFFICIAL started with fans and streamers who backed the roster every single day. That
                is why every bracket, every payout and every ruling is published openly.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <ButtonLink href="/register">Join the arena</ButtonLink>
                <ButtonLink href={settings[SETTING_KEYS.discordUrl]} variant="secondary" target="_blank" rel="noopener noreferrer">
                  Community Discord
                </ButtonLink>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Players", value: stats.players },
                { label: "Teams", value: stats.teams },
                { label: "Events run", value: stats.tournaments },
              ].map((item) => (
                <div key={item.label} className="glass rounded-xl px-3 py-4 text-center">
                  <p className="font-display text-xl font-semibold text-white">{item.value}</p>
                  <p className="mt-0.5 text-[9px] uppercase tracking-[0.16em] text-steel-500">{item.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* sponsors: only when real sponsor data exists */}
      {sponsors.length > 0 ? (
        <section className="container-tmt mt-20">
          <div className="rounded-2xl border border-white/[0.07] bg-white/[0.015] px-6 py-8">
            <p className="eyebrow text-center">Partners & sponsors</p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-6">
              {sponsors.map((sponsor) =>
                sponsor.website_url ? (
                  <a
                    key={sponsor.id}
                    href={sponsor.website_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="opacity-70 transition hover:opacity-100"
                  >
                    <SponsorMark sponsor={sponsor} />
                  </a>
                ) : (
                  <SponsorMark key={sponsor.id} sponsor={sponsor} />
                )
              )}
            </div>
          </div>
        </section>
      ) : null}

      {/* closing CTA */}
      <section className="container-tmt mt-20">
        <div className="relative overflow-hidden rounded-3xl border border-ember-500/25 bg-gradient-to-br from-ember-700/25 via-ink-900 to-ink-950 p-8 text-center sm:p-14">
          <div className="absolute inset-0 grid-lines opacity-30" />
          <div className="relative">
            <p className="eyebrow">Season registration</p>
            <h2 className="mx-auto mt-3 max-w-2xl font-display text-3xl font-bold leading-tight text-white sm:text-4xl">
              Your next clutch starts with a slot.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm text-steel-300">
              Create a free player account, link your Free Fire ID and register for the next TMT lobby.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <ButtonLink href="/register" size="lg">
                Create player account
              </ButtonLink>
              <ButtonLink href="/matches" variant="secondary" size="lg">
                See open tournaments
              </ButtonLink>
            </div>
            <p className="mt-5 text-[11px] text-steel-500">
              {results.length > 0
                ? `Last result published ${relativeTime(results[0].created_at)}`
                : "Fair play verified · Manual payment review · Published results"}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

function SponsorMark({ sponsor }: { sponsor: { name: string; logo_url: string | null; tier: string } }) {
  if (sponsor.logo_url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={sponsor.logo_url} alt={sponsor.name} className="h-9 w-auto opacity-80" />
    );
  }
  return (
    <div className="text-center">
      <p className="font-display text-lg font-semibold uppercase tracking-[0.2em] text-steel-300">{sponsor.name}</p>
      <p className="text-[9px] uppercase tracking-[0.22em] text-steel-600">{sponsor.tier}</p>
    </div>
  );
}
