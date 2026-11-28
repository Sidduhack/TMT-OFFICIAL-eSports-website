import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, EmptyState, SectionHeading } from "@/components/ui";
import {
  CancelInvitationAction,
  CreateTeamForm,
  DeleteTeamAction,
  InvitationActions,
  InvitePlayerForm,
  LeaveTeamAction,
  RemoveMemberAction,
  TransferLeadershipForm,
} from "@/components/player/team-forms";
import { requireUser } from "@/lib/auth";
import {
  getInvitations,
  getMyTeams,
  getTeamMembers,
  getTeamPendingInvitations,
  listTournaments,
} from "@/lib/queries";
import { formatDate, modeLabel, registrationStatusMeta, teamSizeFor } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Team hub" };

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ tournament?: string }>;
}) {
  const user = await requireUser();
  const { tournament } = await searchParams;

  const [teams, invitations, openTournaments] = await Promise.all([
    getMyTeams(user.id),
    getInvitations(user.id),
    listTournaments({ statuses: ["registration_open", "upcoming"], limit: 40 }),
  ]);

  const incoming = invitations.filter((invitation) => invitation.direction === "incoming" && invitation.status === "pending");
  const teamTournaments = openTournaments.filter((item) => item.game_mode !== "solo");

  const details = await Promise.all(
    teams.map(async (summary) => ({
      summary,
      members: await getTeamMembers(summary.team.id),
      pending: await getTeamPendingInvitations(summary.team.id),
    }))
  );

  return (
    <div className="container-tmt pt-28 sm:pt-32">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Squads</p>
          <h1 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">Team hub</h1>
          <p className="mt-2 max-w-2xl text-sm text-steel-400">
            Create a roster, invite up to six players and register your lineup for duo and squad lobbies.
          </p>
        </div>
        <ButtonLink href="/matches" variant="secondary" size="sm">
          Solo tournaments →
        </ButtonLink>
      </div>

      {incoming.length > 0 ? (
        <section className="mt-8">
          <div className="panel p-5">
            <h2 className="font-display text-base font-semibold text-white">Team invitations</h2>
            <div className="mt-3 space-y-2">
              {incoming.map((invitation) => (
                <div
                  key={invitation.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ember-500/25 bg-ember-500/[0.06] px-4 py-3"
                >
                  <div>
                    <p className="text-[13px] font-medium text-white">{invitation.team_name}</p>
                    <p className="text-[11px] text-steel-400">
                      {invitation.tournament_title} · {modeLabel(invitation.game_mode)}
                    </p>
                  </div>
                  <InvitationActions invitationId={invitation.id} />
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      <section className="mt-8">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-steel-500">
          Your teams ({details.length})
        </h2>

        {details.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="You are not in a team yet"
              description="Create a team below, or accept an invitation to join an existing roster."
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            {details.map(({ summary, members, pending }) => {
              const required = teamSizeFor(summary.game_mode);
              const isLeader = Boolean(summary.is_leader);
              const canEdit = isLeader && !summary.registration_status;
              return (
                <article key={summary.team.id} className="panel p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-lg font-semibold text-white">{summary.team.name}</h3>
                        {summary.team.tag ? (
                          <span className="rounded border border-white/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] text-steel-300">
                            {summary.team.tag}
                          </span>
                        ) : null}
                      </div>
                      <Link
                        href={`/matches/${summary.tournament_slug}`}
                        className="mt-0.5 block text-[12px] text-steel-400 hover:text-ember-300"
                      >
                        {summary.tournament_title} · {formatDate(summary.match_date)}
                      </Link>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <Badge tone="neutral">{modeLabel(summary.game_mode)}</Badge>
                      {summary.registration_status ? (
                        <Badge tone={registrationStatusMeta[summary.registration_status].tone}>
                          {registrationStatusMeta[summary.registration_status].label}
                        </Badge>
                      ) : (
                        <Badge tone="warning">Not registered</Badge>
                      )}
                    </div>
                  </div>

                  <div className="mt-4">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-steel-500">
                      Roster · {members.length}/6 (need {required} to compete)
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {members.map((member) => (
                        <li
                          key={member.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-ember-500/15 text-[9px] font-bold uppercase text-ember-200">
                              {member.member_role === "leader" ? "C" : "P"}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[12px] text-white">
                                {member.free_fire_name || member.full_name}
                              </p>
                              <p className="truncate text-[10px] text-steel-500">{member.email}</p>
                            </div>
                          </div>
                          {isLeader && member.member_role !== "leader" && canEdit ? (
                            <RemoveMemberAction memberId={member.id} />
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {pending.length > 0 ? (
                    <div className="mt-3">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-steel-500">
                        Pending invites
                      </p>
                      <ul className="mt-2 space-y-1.5">
                        {pending.map((invite) => (
                          <li
                            key={invite.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] px-3 py-2 text-[12px] text-steel-300"
                          >
                            <span className="truncate">{invite.free_fire_name || invite.full_name}</span>
                            <CancelInvitationAction invitationId={invite.id} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {canEdit ? (
                    <div className="mt-4 space-y-2 border-t border-white/[0.07] pt-4">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-steel-500">
                        Invite a player
                      </p>
                      <InvitePlayerForm teamId={summary.team.id} />
                    </div>
                  ) : null}

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/[0.07] pt-3">
                    <ButtonLink href={`/matches/${summary.tournament_slug}`} size="sm" variant="secondary">
                      Tournament
                    </ButtonLink>
                    {isLeader && canEdit ? (
                      <TransferLeadershipForm
                        teamId={summary.team.id}
                        members={members.filter((member) => member.member_role !== "leader")}
                      />
                    ) : null}
                    {!isLeader ? <LeaveTeamAction teamId={summary.team.id} /> : null}
                    {isLeader && !summary.registration_status ? <DeleteTeamAction teamId={summary.team.id} /> : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="mt-12">
        <SectionHeading
          eyebrow="Recruit"
          title="Create a new squad"
          description="Teams are created per tournament. Up to six players can hold a slot; the active lineup follows the tournament format."
        />
        <div className="panel mt-5 max-w-xl p-6">
          <CreateTeamForm
            tournaments={teamTournaments.map((item) => ({
              id: item.id,
              title: item.title,
              game_mode: item.game_mode,
            }))}
            defaultTournamentId={tournament}
          />
        </div>
      </section>
    </div>
  );
}
