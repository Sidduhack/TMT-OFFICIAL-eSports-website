"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { all, batch, execute, newId, nowIso, one } from "@/lib/db";
import { getSessionUser, requireUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { notifyUser, notifyUsers } from "@/lib/notifications";
import { getSetting, SETTING_KEYS } from "@/lib/settings";
import { getMyRegistration, getTournamentById } from "@/lib/queries";
import { teamSizeFor } from "@/lib/format";
import { fail, isUniqueViolation, succeed, type ActionState } from "@/lib/action-state";
import { parseForm, teamSchema } from "@/lib/validation";

/* ------------------------------ registration ------------------------------ */

export async function registerForTournamentAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const teamIdRaw = formData.get("teamId");
  const teamId = typeof teamIdRaw === "string" && teamIdRaw.trim() ? teamIdRaw.trim() : null;

  const tournament = await getTournamentById(tournamentId);
  if (!tournament) return fail("This tournament no longer exists.");
  if (tournament.archived_at) return fail("This tournament has been archived.");
  if (tournament.entry_fee !== 0) return fail("This tournament is unavailable while the platform is running free matches only.");
  if (!["registration_open", "upcoming"].includes(tournament.status)) {
    return fail("Registration is not open for this tournament.");
  }
  if (new Date(tournament.registration_deadline).getTime() < Date.now()) {
    return fail("The registration deadline has passed.");
  }
  const paused = await getSetting(SETTING_KEYS.registrationPaused);
  if (paused === "true") return fail("Registrations are temporarily paused by the organisers.");

  const existing = await getMyRegistration(tournament.id, user.id);
  if (existing && existing.status !== "cancelled" && existing.status !== "rejected") {
    return fail("You are already registered for this tournament.");
  }

  if (tournament.game_mode !== "solo") {
    if (!teamId) return fail("Create or join a team before registering.");
    const team = await one<{ id: string; name: string; leader_id: string }>(
      "SELECT id, name, leader_id FROM teams WHERE id = ? AND tournament_id = ?",
      teamId,
      tournament.id
    );
    if (!team) return fail("That team is not registered for this tournament.");
    if (team.leader_id !== user.id) return fail("Only the team leader can register the team.");

    const memberCount = await one<{ count: number }>(
      "SELECT COUNT(*) AS count FROM team_members WHERE team_id = ?",
      team.id
    );
    const required = teamSizeFor(tournament.game_mode);
    if ((memberCount?.count ?? 0) < required) {
      return fail(
        `Your ${tournament.game_mode} roster needs at least ${required} players before you can register.`
      );
    }

    const teamRegistration = await one<{ id: string; status: string }>(
      "SELECT id, status FROM tournament_registrations WHERE team_id = ? AND status IN ('pending_payment','under_review','confirmed')",
      team.id
    );
    if (teamRegistration) return fail("This team is already registered for the tournament.");
  }

  const timestamp = nowIso();
  const registrationId = existing?.id ?? newId();
  const status = "under_review";

  // Capacity reservation and registration reuse are conditional database writes.
  // Reusing cancelled/rejected rows respects the one-registration-per-player index.
  try {
    const result = existing
      ? await execute(
          `UPDATE tournament_registrations
              SET team_id = ?, status = ?, slot_no = NULL, notes = NULL, updated_at = ?
            WHERE id = ? AND status IN ('cancelled','rejected')
              AND (SELECT COUNT(*) FROM tournament_registrations
                    WHERE tournament_id = ? AND status IN ('confirmed','under_review','pending_payment')) < ?`,
          teamId,
          status,
          timestamp,
          existing.id,
          tournament.id,
          tournament.max_slots
        )
      : await execute(
          `INSERT INTO tournament_registrations
             (id, tournament_id, user_id, team_id, status, slot_no, notes, created_at, updated_at)
           SELECT ?, ?, ?, ?, ?, NULL, NULL, ?, ?
            WHERE (
              SELECT COUNT(*) FROM tournament_registrations
               WHERE tournament_id = ? AND status IN ('confirmed','under_review','pending_payment')
            ) < ?`,
          registrationId,
          tournament.id,
          user.id,
          teamId,
          status,
          timestamp,
          timestamp,
          tournament.id,
          tournament.max_slots
        );
    if (result.changes === 0) return fail("All slots for this tournament are taken, or this registration was already changed.");
  } catch (error) {
    if (isUniqueViolation(error)) return fail("You or your team are already registered for this tournament.");
    throw error;
  }

  const registrationRecipients = teamId
    ? (await all<{ user_id: string }>(
        "SELECT user_id FROM team_members WHERE team_id = ?",
        teamId
      )).map((member) => member.user_id)
    : [user.id];
  await notifyUsers(registrationRecipients, {
    title: "Registration received",
    body: `Your registration for ${tournament.title} is awaiting organiser approval. Your slot will be assigned after approval.`,
    type: "info",
    link: `/matches/${tournament.slug}`,
  });

  const staff = await all<{ id: string }>(
    "SELECT id FROM users WHERE role IN ('admin','super_admin','tournament_manager') AND status = 'active'"
  );
  await notifyUsers(
    staff.map((s) => s.id),
    {
      title: "Registration awaiting approval",
      body: `${user.fullName} submitted a registration for ${tournament.title}.`,
      type: "info",
      link: "/admin/matches",
    }
  );

  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "tournament_registered",
    entityType: "registration",
    entityId: registrationId,
    meta: { tournamentId: tournament.id, teamId, status },
  });

  revalidatePath(`/matches/${tournament.slug}`);
  revalidatePath("/my-matches");
  revalidatePath("/dashboard");
  return succeed("Registration submitted. Your slot will be assigned after organiser approval.");
}

export async function cancelRegistrationAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();
  const registrationId = String(formData.get("registrationId") ?? "");

  const registration = await one<{
    id: string;
    user_id: string;
    tournament_id: string;
    team_id: string | null;
    status: string;
    slot_no: number | null;
  }>(
    "SELECT id, user_id, tournament_id, team_id, status, slot_no FROM tournament_registrations WHERE id = ?",
    registrationId
  );
  if (!registration) return fail("Registration not found.");

  const isCaptain = registration.user_id === user.id;
  const isTeamLeader = registration.team_id
    ? Boolean(
        await one<{ id: string }>(
          "SELECT id FROM teams WHERE id = ? AND leader_id = ?",
          registration.team_id,
          user.id
        )
      )
    : false;
  if (!isCaptain && !isTeamLeader) return fail("You are not allowed to cancel this registration.");

  const tournament = await getTournamentById(registration.tournament_id);
  if (!tournament) return fail("Tournament not found.");
  if (tournament.status === "live") return fail("Matches are live — cancellations are closed.");
  if (new Date(tournament.registration_deadline).getTime() < Date.now()) {
    return fail("The registration window has closed.");
  }
  if (registration.status === "cancelled") return succeed("Registration already cancelled.");

  await execute(
    "UPDATE tournament_registrations SET status = 'cancelled', slot_no = NULL, updated_at = ? WHERE id = ?",
    nowIso(),
    registration.id
  );

  const teamMembers = registration.team_id
    ? await all<{ user_id: string }>("SELECT user_id FROM team_members WHERE team_id = ?", registration.team_id)
    : [];
  await notifyUsers([registration.user_id, ...teamMembers.map((m) => m.user_id)], {
    title: "Registration cancelled",
    body: `Your free registration for ${tournament.title} has been cancelled.`,
    type: "warning",
    link: "/my-matches",
  });

  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "registration_cancelled",
    entityType: "registration",
    entityId: registration.id,
    meta: { tournamentId: tournament.id },
  });

  revalidatePath("/my-matches");
  revalidatePath(`/matches/${tournament.slug}`);
  return succeed("Registration cancelled.");
}

/* --------------------------------- teams --------------------------------- */

export async function createTeamAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const tournamentId = String(formData.get("tournamentId") ?? "");
  const parsed = parseForm(teamSchema, formData);
  if (!parsed.success) return fail("Check the team details.", parsed.errors);

  const tournament = await getTournamentById(tournamentId);
  if (!tournament || tournament.archived_at) return fail("Tournament not found or unavailable.");
  if (tournament.game_mode === "solo") return fail("Solo tournaments do not use teams.");
  if (tournament.entry_fee !== 0) return fail("Teams are available only for free tournaments during this MVP.");
  if (!["registration_open", "upcoming"].includes(tournament.status)) {
    return fail("Team creation is closed for this tournament.");
  }
  if (new Date(tournament.registration_deadline).getTime() < Date.now()) {
    return fail("The registration deadline has passed.");
  }

  const alreadyInTeam = await one<{ id: string }>(
    `SELECT tm.id FROM teams tm
       LEFT JOIN team_members m ON m.team_id = tm.id
      WHERE tm.tournament_id = ? AND (tm.leader_id = ? OR m.user_id = ?) LIMIT 1`,
    tournament.id,
    user.id,
    user.id
  );
  if (alreadyInTeam) return fail("You are already part of a team in this tournament.");

  const teamId = newId();
  const timestamp = nowIso();
  try {
    await batch([
      {
        sql: `INSERT INTO teams (id, tournament_id, name, tag, leader_id, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
        params: [teamId, tournament.id, parsed.data.name, parsed.data.tag || null, user.id, timestamp, timestamp],
      },
      {
        sql: `INSERT INTO team_members (id, team_id, user_id, member_role, joined_at)
              VALUES (?, ?, ?, 'leader', ?)`,
        params: [newId(), teamId, user.id, timestamp],
      },
    ]);
  } catch (error) {
    if (isUniqueViolation(error)) return fail("That team name is already taken for this tournament.", { name: "Name taken" });
    throw error;
  }

  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "team_created",
    entityType: "team",
    entityId: teamId,
    meta: { tournamentId: tournament.id, name: parsed.data.name },
  });

  revalidatePath("/team");
  revalidatePath(`/matches/${tournament.slug}`);
  return succeed("Team created. Invite your squad to join.");
}

export async function invitePlayerAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const teamId = String(formData.get("teamId") ?? "");
  const identifier = String(formData.get("identifier") ?? "").trim().toLowerCase();
  if (identifier.length < 3) return fail("Enter the player's email or Free Fire UID.");

  const team = await one<{ id: string; tournament_id: string; leader_id: string; name: string }>(
    "SELECT id, tournament_id, leader_id, name FROM teams WHERE id = ?",
    teamId
  );
  if (!team) return fail("Team not found.");
  if (team.leader_id !== user.id) return fail("Only the team leader can invite players.");

  const tournament = await getTournamentById(team.tournament_id);
  if (!tournament || tournament.archived_at) return fail("This tournament is unavailable.");
  if (!["registration_open", "upcoming"].includes(tournament.status)) {
    return fail("Team invitations are closed for this tournament.");
  }
  if (new Date(tournament.registration_deadline).getTime() < Date.now()) {
    return fail("The registration deadline has passed.");
  }
  const activeRegistration = await one<{ id: string }>(
    "SELECT id FROM tournament_registrations WHERE team_id = ? AND status IN ('pending_payment','under_review','confirmed')",
    team.id
  );
  if (activeRegistration) return fail("The roster is locked after tournament registration.");

  const memberCount = await one<{ count: number }>("SELECT COUNT(*) AS count FROM team_members WHERE team_id = ?", team.id);
  if ((memberCount?.count ?? 0) >= 6) return fail("A team can hold at most 6 registered members.");

  const invitee = await one<{
    id: string;
    full_name: string;
    status: string;
  }>(
    `SELECT u.id, u.full_name, u.status
       FROM users u LEFT JOIN player_profiles p ON p.user_id = u.id
      WHERE u.email = ? OR p.free_fire_uid = ?
      LIMIT 1`,
    identifier,
    identifier
  );
  if (!invitee) return fail("No player found with that email or Free Fire UID.");
  if (invitee.id === user.id) return fail("You cannot invite yourself.");
  if (invitee.status !== "active") return fail("That account is not active.");

  const inAnotherTeam = await one<{ id: string }>(
    `SELECT tm.id FROM teams tm
       LEFT JOIN team_members m ON m.team_id = tm.id
      WHERE tm.tournament_id = ? AND (tm.leader_id = ? OR m.user_id = ?) LIMIT 1`,
    team.tournament_id,
    invitee.id,
    invitee.id
  );
  if (inAnotherTeam) return fail("That player is already part of a team in this tournament.");

  try {
    await execute(
      `INSERT INTO team_invitations (id, team_id, invited_user_id, invited_by, status, created_at, responded_at)
       VALUES (?, ?, ?, ?, 'pending', ?, NULL)`,
      newId(),
      team.id,
      invitee.id,
      user.id,
      nowIso()
    );
  } catch (error) {
    if (isUniqueViolation(error)) return fail("An invitation is already pending for that player.");
    throw error;
  }

  await notifyUser({
    userId: invitee.id,
    title: `Team invite — ${team.name}`,
    body: `${user.fullName} invited you to join ${team.name}. Accept or decline from your team page.`,
    type: "info",
    link: "/team",
  });

  revalidatePath("/team");
  return succeed(`Invitation sent to ${invitee.full_name}.`);
}

export async function respondToInvitationAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const user = await requireUser();
  const invitationId = String(formData.get("invitationId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (decision !== "accept" && decision !== "reject") return fail("Invalid response.");

  const invitation = await one<{
    id: string;
    team_id: string;
    invited_user_id: string;
    status: string;
    tournament_id: string;
    team_name: string;
    leader_id: string;
  }>(
    `SELECT i.id, i.team_id, i.invited_user_id, i.status, tm.tournament_id, tm.name AS team_name, tm.leader_id
       FROM team_invitations i JOIN teams tm ON tm.id = i.team_id
      WHERE i.id = ?`,
    invitationId
  );
  if (!invitation) return fail("Invitation not found.");
  if (invitation.invited_user_id !== user.id) return fail("This invitation is not addressed to you.");
  if (invitation.status !== "pending") return fail("This invitation has already been answered.");

  if (decision === "reject") {
    const rejected = await execute(
      "UPDATE team_invitations SET status = 'rejected', responded_at = ? WHERE id = ? AND status = 'pending'",
      nowIso(),
      invitation.id
    );
    if (rejected.changes === 0) return fail("This invitation has already been answered.");
    await notifyUser({
      userId: invitation.leader_id,
      title: "Invitation declined",
      body: `${user.fullName} declined the invite to ${invitation.team_name}.`,
      type: "info",
      link: "/team",
    });
    revalidatePath("/team");
    return succeed("Invitation declined.");
  }

  const tournament = await getTournamentById(invitation.tournament_id);
  if (!tournament || tournament.archived_at) return fail("This tournament is unavailable.");
  if (!["registration_open", "upcoming"].includes(tournament.status)) {
    return fail("This tournament is no longer accepting team members.");
  }
  if (new Date(tournament.registration_deadline).getTime() < Date.now()) {
    return fail("The registration deadline has passed.");
  }

  const activeRegistration = await one<{ id: string }>(
    "SELECT id FROM tournament_registrations WHERE team_id = ? AND status IN ('pending_payment','under_review','confirmed')",
    invitation.team_id
  );
  if (activeRegistration) return fail("This team has already registered; its roster is locked.");

  const inAnotherTeam = await one<{ id: string }>(
    `SELECT tm.id FROM teams tm
       LEFT JOIN team_members m ON m.team_id = tm.id
      WHERE tm.tournament_id = ? AND (tm.leader_id = ? OR m.user_id = ?) AND tm.id <> ?
      LIMIT 1`,
    invitation.tournament_id,
    user.id,
    user.id,
    invitation.team_id
  );
  if (inAnotherTeam) return fail("You are already part of another team in this tournament.");

  try {
    const joinedAt = nowIso();
    const inserted = await execute(
      `INSERT INTO team_members (id, team_id, user_id, member_role, joined_at)
       SELECT ?, ?, ?, 'member', ?
        WHERE (SELECT COUNT(*) FROM team_members WHERE team_id = ?) < 6
          AND EXISTS (
            SELECT 1 FROM team_invitations
             WHERE id = ? AND invited_user_id = ? AND status = 'pending'
          )`,
      newId(),
      invitation.team_id,
      user.id,
      joinedAt,
      invitation.team_id,
      invitation.id,
      user.id
    );
    if (inserted.changes === 0) return fail("That invitation expired or the team is already full (6 members).");

    await execute(
      "UPDATE team_invitations SET status = 'accepted', responded_at = ? WHERE id = ? AND status = 'pending'",
      nowIso(),
      invitation.id
    );
  } catch (error) {
    if (isUniqueViolation(error)) return fail("You are already a member of this team.");
    throw error;
  }

  await notifyUser({
    userId: invitation.leader_id,
    title: "Invitation accepted",
    body: `${user.fullName} joined ${invitation.team_name}.`,
    type: "success",
    link: "/team",
  });

  revalidatePath("/team");
  return succeed(`You joined ${invitation.team_name}.`);
}

export async function cancelInvitationAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const invitationId = String(formData.get("invitationId") ?? "");
  const invitation = await one<{ id: string; leader_id: string; status: string }>(
    `SELECT i.id, tm.leader_id, i.status FROM team_invitations i
       JOIN teams tm ON tm.id = i.team_id WHERE i.id = ?`,
    invitationId
  );
  if (!invitation) return fail("Invitation not found.");
  if (invitation.leader_id !== user.id) return fail("Only the team leader can cancel invitations.");
  if (invitation.status !== "pending") return fail("Only pending invitations can be cancelled.");

  const cancelled = await execute(
    "UPDATE team_invitations SET status = 'cancelled', responded_at = ? WHERE id = ? AND status = 'pending'",
    nowIso(),
    invitation.id
  );
  if (cancelled.changes === 0) return fail("This invitation has already been answered.");
  revalidatePath("/team");
  return succeed("Invitation cancelled.");
}

export async function removeTeamMemberAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const memberId = String(formData.get("memberId") ?? "");
  const member = await one<{
    id: string;
    team_id: string;
    user_id: string;
    member_role: string;
    leader_id: string;
    tournament_id: string;
  }>(
    `SELECT m.id, m.team_id, m.user_id, m.member_role, tm.leader_id, tm.tournament_id
       FROM team_members m JOIN teams tm ON tm.id = m.team_id WHERE m.id = ?`,
    memberId
  );
  if (!member) return fail("Team member not found.");
  if (member.leader_id !== user.id) return fail("Only the team leader can remove members.");
  if (member.member_role === "leader" || member.user_id === user.id) {
    return fail("The team leader cannot be removed.");
  }

  const registration = await one<{ id: string; status: string }>(
    "SELECT id, status FROM tournament_registrations WHERE team_id = ? AND status IN ('confirmed','under_review','pending_payment')",
    member.team_id
  );
  if (registration) return fail("You cannot change the roster after the team is registered.");

  await execute("DELETE FROM team_members WHERE id = ?", member.id);
  await notifyUser({
    userId: member.user_id,
    title: "Removed from team",
    body: "The team leader removed you from the roster.",
    type: "warning",
    link: "/team",
  });
  revalidatePath("/team");
  return succeed("Member removed.");
}

export async function leaveTeamAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const teamId = String(formData.get("teamId") ?? "");
  const team = await one<{ id: string; leader_id: string; tournament_id: string; name: string }>(
    "SELECT id, leader_id, tournament_id, name FROM teams WHERE id = ?",
    teamId
  );
  if (!team) return fail("Team not found.");
  if (team.leader_id === user.id) {
    return fail("Leaders must transfer leadership or delete the team instead of leaving.");
  }
  const membership = await one<{ id: string }>(
    "SELECT id FROM team_members WHERE team_id = ? AND user_id = ?",
    team.id,
    user.id
  );
  if (!membership) return fail("You are not a member of this team.");
  const registration = await one<{ id: string }>(
    "SELECT id FROM tournament_registrations WHERE team_id = ? AND status IN ('confirmed','under_review','pending_payment')",
    team.id
  );
  if (registration) return fail("You cannot leave after the team is registered. Ask the organisers for help.");

  await execute("DELETE FROM team_members WHERE team_id = ? AND user_id = ?", team.id, user.id);
  await notifyUser({
    userId: team.leader_id,
    title: "Player left your team",
    body: `${user.fullName} left ${team.name}.`,
    type: "warning",
    link: "/team",
  });
  revalidatePath("/team");
  return succeed("You left the team.");
}

export async function transferLeadershipAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const teamId = String(formData.get("teamId") ?? "");
  const newLeaderId = String(formData.get("newLeaderId") ?? "");

  const team = await one<{ id: string; leader_id: string; name: string }>(
    "SELECT id, leader_id, name FROM teams WHERE id = ?",
    teamId
  );
  if (!team) return fail("Team not found.");
  if (team.leader_id !== user.id) return fail("Only the current leader can transfer leadership.");
  if (newLeaderId === user.id) return fail("Choose a different player.");

  const member = await one<{ id: string }>(
    "SELECT id FROM team_members WHERE team_id = ? AND user_id = ?",
    team.id,
    newLeaderId
  );
  if (!member) return fail("That player is not on your roster.");

  await batch([
    { sql: "UPDATE teams SET leader_id = ?, updated_at = ? WHERE id = ?", params: [newLeaderId, nowIso(), team.id] },
    {
      sql: "UPDATE team_members SET member_role = 'member' WHERE team_id = ? AND member_role = 'leader'",
      params: [team.id],
    },
    {
      sql: "UPDATE team_members SET member_role = 'leader' WHERE team_id = ? AND user_id = ?",
      params: [team.id, newLeaderId],
    },
  ]);

  await notifyUser({
    userId: newLeaderId,
    title: "You are now team leader",
    body: `Leadership of ${team.name} was transferred to you.`,
    type: "info",
    link: "/team",
  });
  revalidatePath("/team");
  return succeed("Leadership transferred.");
}

export async function deleteTeamAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const teamId = String(formData.get("teamId") ?? "");
  const team = await one<{ id: string; leader_id: string; name: string; tournament_id: string }>(
    "SELECT id, leader_id, name, tournament_id FROM teams WHERE id = ?",
    teamId
  );
  if (!team) return fail("Team not found.");
  if (team.leader_id !== user.id) return fail("Only the team leader can delete the team.");

  const registration = await one<{ id: string; status: string }>(
    "SELECT id, status FROM tournament_registrations WHERE team_id = ? AND status IN ('confirmed','under_review','pending_payment')",
    team.id
  );
  if (registration) return fail("Cancel the team registration before deleting the team.");

  await execute("DELETE FROM teams WHERE id = ?", team.id);
  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "team_deleted",
    entityType: "team",
    entityId: team.id,
    meta: { name: team.name, tournamentId: team.tournament_id },
  });
  revalidatePath("/team");
  return succeed("Team deleted.");
}

export async function goToTournamentAction(formData: FormData): Promise<void> {
  const slug = String(formData.get("slug") ?? "");
  await getSessionUser();
  redirect(`/matches/${slug}`);
}
