import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Alert, Badge, ButtonLink, Divider } from "@/components/ui";
import { Countdown } from "@/components/site/countdown";
import { RoomCredentials } from "@/components/player/room-credentials";
import { requireUser } from "@/lib/auth";
import { getRoomAccess, getRoomPreview, getTournamentById } from "@/lib/queries";
import { formatDate, formatMatchTime, modeLabel, tournamentStatusMeta } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Match room", robots: { index: false, follow: false } };

export default async function RoomPage({ params }: { params: Promise<{ matchId: string }> }) {
  const user = await requireUser();
  const { matchId } = await params;

  const tournament = await getTournamentById(matchId);
  if (!tournament) notFound();

  const [access, room] = await Promise.all([getRoomAccess(tournament.id, user.id), getRoomPreview(tournament.id)]);
  const statusMeta = tournamentStatusMeta[tournament.status];
  const roomReady = Boolean(room?.published);

  return (
    <div className="container-tmt pt-28 sm:pt-32">
      <nav className="flex items-center gap-2 text-[11px] text-steel-500">
        <Link href="/my-matches" className="hover:text-white">
          My matches
        </Link>
        <span>/</span>
        <span className="text-steel-400">Room</span>
      </nav>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
        <Badge tone="neutral">{modeLabel(tournament.game_mode)}</Badge>
        <span className="text-[11px] text-steel-500">
          {formatDate(tournament.match_date)} · {formatMatchTime(tournament.match_time)}
        </span>
      </div>

      <h1 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">Match room</h1>
      <p className="mt-1 text-sm text-steel-400">{tournament.title}</p>

      <div className="mt-8 grid gap-5 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
        <section className="panel p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-white">Room credentials</h2>
            <span className="text-[10px] uppercase tracking-[0.16em] text-steel-500">Private</span>
          </div>
          <Divider className="my-4" />

          {!access.authorized ? (
            <div className="space-y-4">
              <Alert tone="warning">
                {access.registration?.status === "under_review"
                  ? "Your payment is under review. Room details unlock the moment your slot is confirmed."
                  : access.registration?.status === "pending_payment"
                    ? "Your slot is not confirmed yet. Submit your payment proof to unlock room credentials."
                    : "You are not a confirmed participant in this tournament."}
              </Alert>
              <ButtonLink href={`/matches/${tournament.slug}`} variant="secondary" size="sm">
                Back to tournament
              </ButtonLink>
            </div>
          ) : !roomReady ? (
            <Alert tone="info">
              The organisers have not published the room yet. Keep this page open — credentials appear
              here before the lobby opens.
            </Alert>
          ) : (
            <div className="space-y-4">
              <RoomCredentials tournamentId={tournament.id} />
              <div className="rounded-xl border border-white/10 bg-black/30 p-4 text-[12px] leading-relaxed text-steel-300">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-steel-500">Match instructions</p>
                <p className="mt-2 whitespace-pre-line">{room?.instructions || tournament.rules || "Join the room 10 minutes before the scheduled start. Late entries forfeit their slot."}</p>
              </div>
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <div className="panel p-5">
            <p className="eyebrow">Lobby</p>
            <div className="mt-3 space-y-2 text-[12px]">
              <div className="flex justify-between">
                <span className="text-steel-500">Map</span>
                <span className="text-white">{tournament.map_selection || "As announced"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-steel-500">Format</span>
                <span className="text-white">{modeLabel(tournament.game_mode)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-steel-500">Slots</span>
                <span className="text-white">
                  {tournament.confirmed_count ?? 0}/{tournament.max_slots}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-steel-500">Your access</span>
                <span className={access.authorized ? "text-emerald-300" : "text-ember-300"}>
                  {access.authorized ? (access.viaTeam ? "Team confirmed" : "Confirmed") : "Locked"}
                </span>
              </div>
            </div>
          </div>

          {tournament.status !== "completed" ? (
            <div className="panel p-5">
              <Countdown target={`${tournament.match_date}T${tournament.match_time}:00+05:30`} label="Lobby opens in" />
            </div>
          ) : null}

          <div className="panel p-5 text-[11px] leading-relaxed text-steel-500">
            Never share room credentials publicly. Views are logged against your account and leaked
            credentials lead to disqualification.
          </div>
        </aside>
      </div>
    </div>
  );
}
