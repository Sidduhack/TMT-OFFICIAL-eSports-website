import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, ButtonLink, Divider, EmptyState } from "@/components/ui";
import { Countdown } from "@/components/site/countdown";
import { RegistrationPanel } from "@/components/player/registration-panel";
import { getSessionUser } from "@/lib/auth";
import {
  getLatestPayment,
  getMyRegistration,
  getPublishedResults,
  getRoom,
  getTeamContext,
  getTournament,
  getTournamentParticipants,
} from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import {
  formatDate,
  formatINR,
  formatMatchTime,
  modeLabel,
  tournamentStatusMeta,
} from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const tournament = await getTournament(slug);
  if (!tournament) return { title: "Tournament not found" };
  return {
    title: tournament.title,
    description: tournament.description.slice(0, 155),
  };
}

export default async function MatchDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const tournament = await getTournament(slug);
  if (!tournament || tournament.archived_at) notFound();

  const user = await getSessionUser();
  const [registration, participants, room, results, settings] = await Promise.all([
    user ? getMyRegistration(tournament.id, user.id) : Promise.resolve(null),
    getTournamentParticipants(tournament.id),
    getRoom(tournament.id),
    getPublishedResults(tournament.id),
    getSettings(),
  ]);
  const payment = registration ? await getLatestPayment(registration.id) : null;
  const team = user && tournament.game_mode !== "solo" ? await getTeamContext(tournament.id, user.id) : null;

  const confirmed = participants.filter((p) => p.status === "confirmed");
  const roomPublished = Boolean(room?.published);
  const statusMeta = tournamentStatusMeta[tournament.status];

  return (
    <div className="pb-10">
      <section className="relative isolate overflow-hidden pb-10 pt-28 sm:pt-32">
        <div className="absolute inset-0 -z-20">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={tournament.banner_url || "/images/tournament-squad.jpg"}
            alt=""
            className="h-full w-full object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/85 to-ink-950/60" />
        </div>
        <div className="container-tmt">
          <nav className="flex items-center gap-2 text-[11px] text-steel-500">
            <Link href="/matches" className="hover:text-white">
              Tournaments
            </Link>
            <span>/</span>
            <span className="truncate text-steel-400">{tournament.title}</span>
          </nav>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
            <span className="rounded-full border border-white/15 bg-black/40 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white">
              {modeLabel(tournament.game_mode)}
            </span>
            {tournament.is_featured ? <Badge tone="info">Featured</Badge> : null}
          </div>

          <h1 className="mt-4 max-w-3xl font-display text-3xl font-bold leading-[1.02] text-white sm:text-5xl">
            {tournament.title}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-steel-300">{tournament.description}</p>

          <div className="mt-8 grid max-w-3xl grid-cols-2 gap-4 sm:grid-cols-4">
            <Meta label="Prize pool" value={formatINR(tournament.prize_pool)} accent />
            <Meta label="Entry fee" value={tournament.entry_fee === 0 ? "Free" : formatINR(tournament.entry_fee)} />
            <Meta label="Match date" value={formatDate(tournament.match_date)} />
            <Meta label="Lobby time" value={formatMatchTime(tournament.match_time)} />
          </div>
        </div>
      </section>

      <div className="container-tmt grid gap-6 lg:grid-cols-[1.55fr_0.85fr] lg:items-start">
        <div className="space-y-5">
          <section className="panel p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-semibold text-white">Match briefing</h2>
              <span className="text-[11px] text-steel-500">
                {tournament.confirmed_count ?? 0}/{tournament.max_slots} slots filled
              </span>
            </div>
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <Detail label="Format" value={modeLabel(tournament.game_mode)} />
              <Detail label="Map" value={tournament.map_selection || "As announced"} />
              <Detail label="Registration closes" value={formatDate(tournament.registration_deadline)} />
            </div>
            <Divider className="my-5" />
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-steel-500">Rules</h3>
              <div className="mt-3 whitespace-pre-line text-[13px] leading-relaxed text-steel-300">
                {tournament.rules || "Standard TMT Free Fire rules apply. Fair play is enforced — teaming, hacks and emulator abuse lead to a permanent ban."}
              </div>
            </div>
          </section>

          <section className="panel p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-semibold text-white">Registered roster</h2>
              <span className="text-[11px] text-steel-500">{confirmed.length} confirmed</span>
            </div>
            {confirmed.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="No confirmed entries yet"
                  description="Be the first to lock a slot in this lobby."
                  action={<ButtonLink href={user ? `/matches/${tournament.slug}` : "/register"} size="sm" variant="secondary">Get started</ButtonLink>}
                />
              </div>
            ) : (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {confirmed.slice(0, 24).map((participant) => (
                  <div
                    key={participant.registration_id}
                    className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-ember-500/15 text-[11px] font-bold text-ember-200">
                      {participant.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={participant.avatar_url} alt="" className="h-full w-full object-cover" />
                      ) : (
                        (participant.team_name ?? participant.free_fire_name ?? participant.full_name).slice(0, 2).toUpperCase()
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-medium text-white">
                        {participant.team_name ?? participant.free_fire_name ?? participant.full_name}
                      </p>
                      <p className="text-[10px] text-steel-500">
                        {participant.team_name
                          ? `${participant.member_count} players · ${
                              participant.team_tag ? participant.team_tag : "squad"
                            }`
                          : `Slot #${participant.slot_no ?? "—"}`}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {results.length > 0 ? (
            <section className="panel overflow-hidden">
              <div className="flex items-center justify-between px-6 py-4">
                <h2 className="font-display text-xl font-semibold text-white">Final standings</h2>
                <Badge tone="success">Published</Badge>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-sm">
                  <thead className="bg-white/[0.03] text-[10px] uppercase tracking-[0.14em] text-steel-500">
                    <tr>
                      <th className="px-4 py-3">#</th>
                      <th className="px-4 py-3">Team / player</th>
                      <th className="px-4 py-3 text-right">Kills</th>
                      <th className="px-4 py-3 text-right">Placement</th>
                      <th className="px-4 py-3 text-right">Points</th>
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((result, index) => (
                      <tr key={result.id} className="border-t border-white/[0.06]">
                        <td className="px-4 py-3 text-steel-400">{index + 1}</td>
                        <td className="px-4 py-3 font-medium text-white">{result.display_name}</td>
                        <td className="px-4 py-3 text-right text-steel-300">{result.kills}</td>
                        <td className="px-4 py-3 text-right text-steel-300">{result.placement || "—"}</td>
                        <td className="px-4 py-3 text-right font-semibold text-ember-300">{result.total_points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </div>

        <div className="space-y-4 lg:sticky lg:top-24">
          <RegistrationPanel
            tournament={tournament}
            user={user}
            registration={registration}
            payment={payment}
            team={team}
            roomPublished={roomPublished}
            settings={settings}
          />

          {tournament.status !== "completed" ? (
            <div className="panel p-5">
              <p className="eyebrow">Countdown</p>
              <div className="mt-3">
                <Countdown target={`${tournament.match_date}T${tournament.match_time}:00+05:30`} label="Lobby opens in" />
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Meta({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/35 px-4 py-3 backdrop-blur">
      <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-steel-500">{label}</p>
      <p className={`mt-1 font-display text-lg font-semibold ${accent ? "text-ember-300" : "text-white"}`}>{value}</p>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-steel-500">{label}</p>
      <p className="mt-1 text-sm text-white">{value}</p>
    </div>
  );
}
