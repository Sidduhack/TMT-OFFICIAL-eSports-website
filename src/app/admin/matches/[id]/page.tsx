import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, ButtonLink } from "@/components/ui";
import { RoomForm, TournamentForm } from "@/components/admin/forms";
import { reviewRegistrationAction } from "@/app/actions/admin";
import { requireRole } from "@/lib/auth";
import { rolesWith } from "@/lib/rbac";
import { getRoom, getTournamentById, getTournamentParticipants, getAllResultsForTournament } from "@/lib/queries";
import { formatDate, formatINR, registrationStatusMeta, tournamentStatusMeta } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edit tournament" };

export default async function AdminMatchEditPage({ params }: { params: Promise<{ id: string }> }) {
  await requireRole(rolesWith("manage_tournaments"));
  const { id } = await params;
  const tournament = await getTournamentById(id);
  if (!tournament) notFound();

  const [room, participants, results] = await Promise.all([
    getRoom(tournament.id),
    getTournamentParticipants(tournament.id),
    getAllResultsForTournament(tournament.id),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/admin/matches" className="text-[11px] text-steel-500 hover:text-white">
            ← Tournaments
          </Link>
          <h1 className="mt-2 font-display text-2xl font-bold text-white">{tournament.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-steel-500">
            <Badge tone={tournamentStatusMeta[tournament.status].tone}>
              {tournamentStatusMeta[tournament.status].label}
            </Badge>
            {formatDate(tournament.match_date)} · {tournament.max_slots} slots ·{" "}
            {tournament.entry_fee === 0 ? "Free entry" : formatINR(tournament.entry_fee)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`/matches/${tournament.slug}`} size="sm" variant="secondary" target="_blank">
            Public page ↗
          </ButtonLink>
          <ButtonLink href={`/admin/results?tournament=${tournament.id}`} size="sm">
            Results
          </ButtonLink>
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.35fr_0.65fr] xl:items-start">
        <section className="panel p-5">
          <h2 className="font-display text-base font-semibold text-white">Tournament details</h2>
          <div className="mt-4">
            <TournamentForm tournament={tournament} />
          </div>
        </section>

        <div className="space-y-4">
          <section className="panel p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-white">Match room</h2>
              <Badge tone={room?.published ? "success" : "neutral"}>
                {room?.published ? "Published" : "Draft"}
              </Badge>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-steel-400">
              Credentials are only released to confirmed participants, and each view is audited.
            </p>
            <div className="mt-4">
              <RoomForm tournamentId={tournament.id} room={room} />
            </div>
          </section>

          {participants.some((participant) => participant.status === "under_review") ? (
            <section className="panel p-5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-base font-semibold text-white">Registration approvals</h2>
                <Badge tone="warning">
                  {participants.filter((participant) => participant.status === "under_review").length} awaiting review
                </Badge>
              </div>
              <ul className="mt-3 space-y-2">
                {participants.filter((participant) => participant.status === "under_review").map((participant) => (
                  <li key={participant.registration_id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.07] px-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-medium text-white">
                        {participant.team_name ?? participant.free_fire_name ?? participant.full_name}
                      </p>
                      <p className="truncate text-[10px] text-steel-500">{participant.email}</p>
                      <p className="text-[10px] text-steel-600">
                        {participant.team_name ? `Team roster · ${participant.member_count} players` : "Solo registration"}
                      </p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <form action={reviewRegistrationAction}>
                        <input type="hidden" name="registrationId" value={participant.registration_id} />
                        <button name="decision" value="approve" className="rounded-lg bg-emerald-500/15 px-3 py-2 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25">
                          Approve
                        </button>
                      </form>
                      <form action={reviewRegistrationAction}>
                        <input type="hidden" name="registrationId" value={participant.registration_id} />
                        <button name="decision" value="reject" className="rounded-lg bg-rose-500/15 px-3 py-2 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/25">
                          Reject
                        </button>
                      </form>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="panel p-5">
            <h2 className="font-display text-base font-semibold text-white">Roster snapshot</h2>
            <p className="mt-1 text-[11px] text-steel-500">
              {participants.filter((p) => p.status === "confirmed").length} confirmed ·{" "}
              {participants.filter((p) => p.status !== "confirmed").length} other
            </p>
            <ul className="mt-3 space-y-1.5">
              {participants.slice(0, 12).map((participant) => (
                <li
                  key={participant.registration_id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[12px] text-white">
                      {participant.team_name ?? participant.free_fire_name ?? participant.full_name}
                    </p>
                    <p className="truncate text-[10px] text-steel-500">{participant.email}</p>
                  </div>
                  <Badge tone={registrationStatusMeta[participant.status].tone}>
                    {registrationStatusMeta[participant.status].label}
                  </Badge>
                </li>
              ))}
              {participants.length === 0 ? (
                <li className="text-[12px] text-steel-400">No registrations yet.</li>
              ) : null}
            </ul>
          </section>

          <section className="panel p-5">
            <h2 className="font-display text-base font-semibold text-white">Results</h2>
            <p className="mt-1 text-[11px] text-steel-500">
              {results.length} entr{results.length === 1 ? "y" : "ies"} ·{" "}
              {results.filter((r) => r.published).length} published
            </p>
            <ButtonLink href={`/admin/results?tournament=${tournament.id}`} variant="secondary" size="sm" className="mt-3">
              Open results manager
            </ButtonLink>
          </section>
        </div>
      </div>
    </div>
  );
}
