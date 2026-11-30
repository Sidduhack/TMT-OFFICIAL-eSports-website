"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { all, batch, execute, newId, nowIso, one, slugify } from "@/lib/db";
import { getClientIp, getSessionUser, sha256Hex } from "@/lib/auth";
import { can, type Permission } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { notifyUser, notifyUsers } from "@/lib/notifications";
import { deleteStoredFile, uploadImage, UploadError } from "@/lib/files";
import { setSetting } from "@/lib/settings";
import { getTournamentById } from "@/lib/queries";
import { fail, succeed, type ActionState } from "@/lib/action-state";
import { teamSizeFor } from "@/lib/format";
import {
  bannerSchema,
  parseForm,
  resultSchema,
  roomSchema,
  sponsorSchema,
  tournamentSchema,
  youtubeSchema,
} from "@/lib/validation";
import type { Role, TournamentStatus } from "@/lib/types";

async function guard(permission: Permission) {
  const user = await getSessionUser();
  if (!user) return { user: null, error: fail("Your session expired. Sign in again.") } as const;
  if (!can(user.role, permission)) {
    return { user: null, error: fail("You do not have permission to perform this action.") } as const;
  }
  return { user, error: null } as const;
}

/* ----------------------------- tournaments -------------------------------- */

export async function saveTournamentAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { user, error } = await guard("manage_tournaments");
  if (!user) return error;

  const parsed = parseForm(tournamentSchema, formData);
  if (!parsed.success) return fail("Please fix the highlighted fields.", parsed.errors);
  const data = parsed.data;

  if (data.entryFee !== 0) {
    return fail("Paid tournaments are disabled for the current free-match MVP. Set the entry fee to ₹0.");
  }

  const deadline = new Date(data.registrationDeadline);
  if (Number.isNaN(deadline.getTime())) {
    return fail("Enter a valid registration deadline.", { registrationDeadline: "Invalid date" });
  }
  const matchStart = new Date(`${data.matchDate}T${data.matchTime}:00+05:30`);
  if (Number.isNaN(matchStart.getTime())) {
    return fail("Enter a valid match date and time.", { matchDate: "Invalid date" });
  }
  if (deadline.getTime() > matchStart.getTime()) {
    return fail("Registration must close before the match starts.", {
      registrationDeadline: "Deadline must be before match time",
    });
  }

  const id = String(formData.get("id") ?? "");
  const timestamp = nowIso();
  const isFeatured = formData.get("isFeatured") ? 1 : 0;
  const existing = id ? await getTournamentById(id) : null;
  if (id && !existing) return fail("Tournament not found.");

  if (existing) {
    const activeRegistrations = (existing.confirmed_count ?? 0) + (existing.pending_count ?? 0);
    if (data.maxSlots < activeRegistrations) {
      return fail(`Maximum slots cannot be lower than the ${activeRegistrations} reserved or confirmed registrations.`);
    }
    if (existing.game_mode !== data.gameMode) {
      const linkedData = await one<{ count: number }>(
        `SELECT
           (SELECT COUNT(*) FROM teams WHERE tournament_id = ?) +
           (SELECT COUNT(*) FROM tournament_registrations WHERE tournament_id = ?) AS count`,
        existing.id,
        existing.id
      );
      if ((linkedData?.count ?? 0) > 0) {
        return fail("Tournament format cannot change after teams or registrations have been created.");
      }
    }
  }

  let bannerUrl = existing?.banner_url ?? null;
  const bannerFile = formData.get("banner");
  if (bannerFile && typeof bannerFile !== "string" && bannerFile.size > 0) {
    try {
      const uploaded = await uploadImage(bannerFile, "tournaments", user.id);
      if (bannerUrl) await deleteStoredFile(bannerUrl);
      bannerUrl = uploaded;
    } catch (uploadError) {
      if (uploadError instanceof UploadError) return fail(uploadError.message, { banner: uploadError.message });
      throw uploadError;
    }
  }

  const values = [
    data.title,
    data.description,
    bannerUrl,
    data.gameMode,
    data.mapSelection || null,
    data.matchDate,
    data.matchTime,
    deadline.toISOString(),
    data.entryFee,
    data.prizePool,
    data.maxSlots,
    data.status,
    data.rules || "",
    isFeatured,
    timestamp,
  ];

  if (existing) {
    await execute(
      `UPDATE tournaments SET title = ?, description = ?, banner_url = ?, game_mode = ?, map_selection = ?,
              match_date = ?, match_time = ?, registration_deadline = ?, entry_fee = ?, prize_pool = ?,
              max_slots = ?, status = ?, rules = ?, is_featured = ?, updated_at = ?
        WHERE id = ?`,
      ...values,
      existing.id
    );
  } else {
    const tournamentId = newId();
    let slug = slugify(data.title) || "tmt-tournament";
    const clash = await one<{ id: string }>("SELECT id FROM tournaments WHERE slug = ?", slug);
    if (clash) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    await execute(
      `INSERT INTO tournaments
         (id, slug, title, description, banner_url, game_mode, map_selection, match_date, match_time,
          registration_deadline, entry_fee, prize_pool, max_slots, status, rules, is_featured,
          created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      tournamentId,
      slug,
      values[0],
      values[1],
      values[2],
      values[3],
      values[4],
      values[5],
      values[6],
      values[7],
      values[8],
      values[9],
      values[10],
      values[11],
      values[12],
      values[13],
      user.id,
      timestamp,
      timestamp
    );
  }

  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: existing ? "tournament_updated" : "tournament_created",
    entityType: "tournament",
    entityId: existing?.id ?? data.title,
    meta: { title: data.title, status: data.status },
    ip: await getClientIp(),
  });

  revalidatePath("/admin/matches");
  revalidatePath("/admin");
  revalidatePath("/matches");
  revalidatePath("/");
  return succeed(existing ? "Tournament updated." : "Tournament created.");
}

export async function changeTournamentStatusAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { user, error } = await guard("manage_tournaments");
  if (!user) return error;

  const id = String(formData.get("tournamentId") ?? "");
  const status = String(formData.get("status") ?? "") as TournamentStatus;
  const allowed: TournamentStatus[] = [
    "draft",
    "upcoming",
    "registration_open",
    "full",
    "live",
    "completed",
    "cancelled",
  ];
  if (!allowed.includes(status)) return fail("Unknown tournament status.");

  const tournament = await getTournamentById(id);
  if (!tournament) return fail("Tournament not found.");

  await execute("UPDATE tournaments SET status = ?, updated_at = ? WHERE id = ?", status, nowIso(), id);
  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "tournament_status_changed",
    entityType: "tournament",
    entityId: id,
    meta: { from: tournament.status, to: status },
    ip: await getClientIp(),
  });

  if (status === "live") {
    const participants = await all<{ user_id: string }>(
      "SELECT user_id FROM tournament_registrations WHERE tournament_id = ? AND status = 'confirmed'",
      id
    );
    await notifyUsers(participants.map((p) => p.user_id), {
      title: "Match is live",
      body: `${tournament.title} has started. Open your match room for credentials.`,
      type: "success",
      link: `/room/${tournament.id}`,
    });
  }

  revalidatePath("/admin/matches");
  revalidatePath("/matches");
  revalidatePath("/");
  return succeed(`Status set to ${status.replace(/_/g, " ")}.`);
}

export async function archiveTournamentAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { user, error } = await guard("manage_tournaments");
  if (!user) return error;
  const id = String(formData.get("tournamentId") ?? "");
  const tournament = await getTournamentById(id);
  if (!tournament) return fail("Tournament not found.");

  await execute("UPDATE tournaments SET archived_at = ?, updated_at = ? WHERE id = ?", nowIso(), nowIso(), id);
  await logAudit({ actorId: user.id, actorEmail: user.email, action: "tournament_archived", entityType: "tournament", entityId: id });
  revalidatePath("/admin/matches");
  return succeed("Tournament archived.");
}

export async function deleteTournamentAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { user, error } = await guard("manage_players");
  if (!user) return error;
  if (user.role !== "super_admin" && user.role !== "admin") return fail("Only admins can delete tournaments.");

  const id = String(formData.get("tournamentId") ?? "");
  const tournament = await getTournamentById(id);
  if (!tournament) return fail("Tournament not found.");

  const registrations = await one<{ count: number }>(
    "SELECT COUNT(*) AS count FROM tournament_registrations WHERE tournament_id = ? AND status IN ('confirmed','under_review')",
    id
  );
  if ((registrations?.count ?? 0) > 0) {
    return fail("This tournament has live registrations. Archive it instead of deleting.");
  }

  await execute("DELETE FROM tournaments WHERE id = ?", id);
  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "tournament_deleted",
    entityType: "tournament",
    entityId: id,
    meta: { title: tournament.title },
  });
  revalidatePath("/admin/matches");
  return succeed("Tournament deleted.");
}

/* -------------------------------- rooms ---------------------------------- */

export async function saveRoomAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user, error } = await guard("manage_tournaments");
  if (!user) return error;

  const tournamentId = String(formData.get("tournamentId") ?? "");
  const tournament = await getTournamentById(tournamentId);
  if (!tournament) return fail("Tournament not found.");

  const parsed = parseForm(roomSchema, formData);
  if (!parsed.success) return fail("Check the room details.", parsed.errors);

  const publish = formData.get("published") ? 1 : 0;
  const timestamp = nowIso();

  await execute(
    `INSERT INTO match_rooms
       (id, tournament_id, room_code, room_password, instructions, published, published_at, updated_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(tournament_id) DO UPDATE SET
       room_code = excluded.room_code,
       room_password = excluded.room_password,
       instructions = excluded.instructions,
       published = excluded.published,
       published_at = CASE WHEN excluded.published = 1 THEN excluded.updated_at ELSE NULL END,
       updated_by = excluded.updated_by,
       updated_at = excluded.updated_at`,
    newId(),
    tournamentId,
    parsed.data.roomCode.trim(),
    parsed.data.roomPassword.trim(),
    parsed.data.instructions || null,
    publish,
    publish ? timestamp : null,
    user.id,
    timestamp
  );

  if (publish) {
    const participants = await all<{ user_id: string }>(
      "SELECT user_id FROM tournament_registrations WHERE tournament_id = ? AND status = 'confirmed'",
      tournamentId
    );
    await notifyUsers(participants.map((p) => p.user_id), {
      title: "Room credentials published",
      body: `Room details for ${tournament.title} are now available in your match room.`,
      type: "success",
      link: `/room/${tournament.id}`,
    });
  }

  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: publish ? "room_published" : "room_updated",
    entityType: "tournament",
    entityId: tournamentId,
  });

  revalidatePath("/admin/matches");
  revalidatePath(`/room/${tournamentId}`);
  return succeed(publish ? "Room details saved and published." : "Room details saved as draft.");
}

/* ---------------------- free registration approval ---------------------- */

export async function reviewRegistrationAction(formData: FormData): Promise<void> {
  const { user } = await guard("manage_tournaments");
  if (!user) redirect("/login");

  const registrationId = String(formData.get("registrationId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  if (!registrationId || !["approve", "reject"].includes(decision)) {
    redirect("/admin/matches?error=invalid-registration-review");
  }

  const registration = await one<{
    id: string;
    tournament_id: string;
    user_id: string;
    team_id: string | null;
    status: string;
    title: string;
    slug: string;
    max_slots: number;
    tournament_status: string;
    archived_at: string | null;
    full_name: string;
    email: string;
  }>(
    `SELECT r.id, r.tournament_id, r.user_id, r.team_id, r.status,
            t.title, t.slug, t.max_slots, t.status AS tournament_status, t.archived_at, u.full_name, u.email
       FROM tournament_registrations r
       JOIN tournaments t ON t.id = r.tournament_id
       JOIN users u ON u.id = r.user_id
      WHERE r.id = ?`,
    registrationId
  );
  if (!registration) redirect("/admin/matches?error=registration-not-found");
  if (registration.status !== "under_review") {
    redirect(`/admin/matches/${registration.tournament_id}?error=registration-already-reviewed`);
  }
  if (
    decision === "approve" &&
    (registration.archived_at || ["draft", "live", "completed", "cancelled"].includes(registration.tournament_status))
  ) {
    redirect(`/admin/matches/${registration.tournament_id}?error=tournament-not-approvable`);
  }

  const timestamp = nowIso();
  if (decision === "approve") {
    const updated = await execute(
      `WITH RECURSIVE slot_numbers(n) AS (
         SELECT 1
         UNION ALL
         SELECT n + 1 FROM slot_numbers WHERE n < ?
       )
       UPDATE tournament_registrations
          SET status = 'confirmed',
              slot_no = (
                SELECT MIN(n) FROM slot_numbers
                 WHERE NOT EXISTS (
                   SELECT 1 FROM tournament_registrations occupied
                    WHERE occupied.tournament_id = ?
                      AND occupied.status = 'confirmed'
                      AND occupied.slot_no = slot_numbers.n
                 )
              ),
              updated_at = ?
        WHERE id = ? AND status = 'under_review'
          AND (SELECT COUNT(*) FROM tournament_registrations
                WHERE tournament_id = ? AND status = 'confirmed') < ?`,
      registration.max_slots,
      registration.tournament_id,
      timestamp,
      registration.id,
      registration.tournament_id,
      registration.max_slots
    );
    if (updated.changes === 0) {
      redirect(`/admin/matches/${registration.tournament_id}?error=no-slots`);
    }
  } else {
    const updated = await execute(
      "UPDATE tournament_registrations SET status = 'rejected', slot_no = NULL, updated_at = ? WHERE id = ? AND status = 'under_review'",
      timestamp,
      registration.id
    );
    if (updated.changes === 0) {
      redirect(`/admin/matches/${registration.tournament_id}?error=registration-already-reviewed`);
    }
  }

  const recipientIds = registration.team_id
    ? (await all<{ user_id: string }>(
        "SELECT user_id FROM team_members WHERE team_id = ?",
        registration.team_id
      )).map((member) => member.user_id)
    : [registration.user_id];
  await notifyUsers(recipientIds, {
    title: decision === "approve" ? "Tournament registration approved" : "Tournament registration declined",
    body: decision === "approve"
      ? `Your registration for ${registration.title} is approved. Your slot is now confirmed.`
      : `Your registration for ${registration.title} was not approved. Contact the organisers if you need help.`,
    type: decision === "approve" ? "success" : "warning",
    link: "/my-matches",
  });

  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: decision === "approve" ? "registration_approved" : "registration_rejected",
    entityType: "registration",
    entityId: registration.id,
    meta: { tournamentId: registration.tournament_id, teamId: registration.team_id },
    ip: await getClientIp(),
  });

  revalidatePath("/admin/matches");
  revalidatePath(`/admin/matches/${registration.tournament_id}`);
  revalidatePath("/admin");
  revalidatePath("/matches");
  revalidatePath(`/matches/${registration.slug}`);
  revalidatePath("/my-matches");
  revalidatePath("/dashboard");
  redirect(`/admin/matches/${registration.tournament_id}?notice=registration-${decision === "approve" ? "approved" : "rejected"}`);
}

/* ------------------------------- results --------------------------------- */

export async function saveResultAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user, error } = await guard("manage_results");
  if (!user) return error;

  const tournamentId = String(formData.get("tournamentId") ?? "");
  const parsed = parseForm(resultSchema, formData);
  if (!parsed.success) return fail("Check the result values.", parsed.errors);

  const registration = await one<{
    id: string;
    tournament_id: string;
    status: string;
    team_id: string | null;
    user_id: string;
    team_name: string | null;
    player_name: string;
    ff_name: string | null;
  }>(
    `SELECT r.id, r.tournament_id, r.status, r.team_id, r.user_id,
            tm.name AS team_name, u.full_name AS player_name, p.free_fire_name AS ff_name
       FROM tournament_registrations r
       JOIN users u ON u.id = r.user_id
       LEFT JOIN player_profiles p ON p.user_id = u.id
       LEFT JOIN teams tm ON tm.id = r.team_id
      WHERE r.id = ? AND r.tournament_id = ?`,
    parsed.data.registrationId,
    tournamentId
  );
  if (!registration) return fail("That registration does not belong to this tournament.");
  if (registration.status !== "confirmed") return fail("Only confirmed registrations can receive results.");

  const displayName = registration.team_name ?? registration.ff_name ?? registration.player_name;
  const total = parsed.data.kills + parsed.data.placementPoints;
  const timestamp = nowIso();
  const existing = await one<{ id: string }>(
    "SELECT id FROM match_results WHERE registration_id = ?",
    registration.id
  );

  let screenshotUrl: string | null = null;
  const file = formData.get("screenshot");
  if (file && typeof file !== "string" && file.size > 0) {
    try {
      screenshotUrl = await uploadImage(file, "results", user.id);
    } catch (uploadError) {
      if (uploadError instanceof UploadError) return fail(uploadError.message, { screenshot: uploadError.message });
      throw uploadError;
    }
  }

  if (existing) {
    await execute(
      `UPDATE match_results
          SET kills = ?, placement = ?, placement_points = ?, total_points = ?,
              screenshot_url = COALESCE(?, screenshot_url), updated_at = ?
        WHERE id = ?`,
      parsed.data.kills,
      parsed.data.placement,
      parsed.data.placementPoints,
      total,
      screenshotUrl,
      timestamp,
      existing.id
    );
  } else {
    await execute(
      `INSERT INTO match_results
         (id, tournament_id, registration_id, team_id, user_id, display_name, kills, placement,
          placement_points, total_points, screenshot_url, published, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      newId(),
      tournamentId,
      registration.id,
      registration.team_id,
      registration.user_id,
      displayName,
      parsed.data.kills,
      parsed.data.placement,
      parsed.data.placementPoints,
      total,
      screenshotUrl,
      user.id,
      timestamp,
      timestamp
    );
  }

  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "result_saved",
    entityType: "tournament",
    entityId: tournamentId,
    meta: { registrationId: registration.id, displayName, total },
  });

  revalidatePath("/admin/results");
  return succeed(`Result saved for ${displayName}. Publish when ready.`);
}

async function rebuildLeaderboard(tournamentId: string): Promise<void> {
  const tournament = await getTournamentById(tournamentId);
  if (!tournament) return;

  const results = await all<{
    id: string;
    user_id: string | null;
    team_id: string | null;
    kills: number;
    placement_points: number;
    total_points: number;
  }>(
    `SELECT id, user_id, team_id, kills, placement_points, total_points
       FROM match_results WHERE tournament_id = ? AND published = 1`,
    tournamentId
  );

  const statements: Array<{ sql: string; params: unknown[] }> = [
    { sql: "DELETE FROM leaderboard_entries WHERE tournament_id = ?", params: [tournamentId] },
  ];

  for (const result of results) {
    const recipients = result.team_id
      ? await all<{ user_id: string }>("SELECT user_id FROM team_members WHERE team_id = ?", result.team_id)
      : result.user_id
        ? [{ user_id: result.user_id }]
        : [];
    for (const recipient of recipients) {
      statements.push({
        sql: `INSERT OR IGNORE INTO leaderboard_entries
                (id, user_id, tournament_id, result_id, team_name, kills, placement_points, total_points, period_day, recorded_at)
              VALUES (?, ?, ?, ?, (SELECT name FROM teams WHERE id = ?), ?, ?, ?, ?, ?)`,
        params: [
          newId(),
          recipient.user_id,
          tournamentId,
          result.id,
          result.team_id,
          result.kills,
          result.placement_points,
          result.total_points,
          tournament.match_date,
          nowIso(),
        ],
      });
    }
  }

  await batch(statements);
}

export async function publishResultsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user, error } = await guard("manage_results");
  if (!user) return error;

  const tournamentId = String(formData.get("tournamentId") ?? "");
  const publish = formData.get("publish") === "1";
  const tournament = await getTournamentById(tournamentId);
  if (!tournament) return fail("Tournament not found.");

  await execute(
    "UPDATE match_results SET published = ?, updated_at = ? WHERE tournament_id = ?",
    publish ? 1 : 0,
    nowIso(),
    tournamentId
  );
  await rebuildLeaderboard(tournamentId);

  if (publish) {
    const participants = await all<{ user_id: string }>(
      "SELECT user_id FROM tournament_registrations WHERE tournament_id = ? AND status = 'confirmed'",
      tournamentId
    );
    await notifyUsers(participants.map((p) => p.user_id), {
      title: "Results published",
      body: `Final standings for ${tournament.title} are live on the leaderboard.`,
      type: "success",
      link: `/matches/${tournament.slug}`,
    });
  }

  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: publish ? "results_published" : "results_unpublished",
    entityType: "tournament",
    entityId: tournamentId,
  });

  revalidatePath("/admin/results");
  revalidatePath("/leaderboard");
  revalidatePath(`/matches/${tournament.slug}`);
  revalidatePath("/");
  return succeed(publish ? "Results published and leaderboard rebuilt." : "Results unpublished.");
}

/* ------------------------------- players --------------------------------- */

export async function setPlayerStatusAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user, error } = await guard("manage_players");
  if (!user) return error;

  const playerId = String(formData.get("playerId") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!["active", "suspended"].includes(status)) return fail("Unknown status.");
  if (playerId === user.id) return fail("You cannot change your own account status.");

  const player = await one<{ id: string; role: Role; full_name: string; status: string }>(
    "SELECT id, role, full_name, status FROM users WHERE id = ?",
    playerId
  );
  if (!player) return fail("Player not found.");
  if (player.role === "super_admin" && user.role !== "super_admin") {
    return fail("Only a super admin can manage another super admin.");
  }
  if (player.role === "super_admin" && user.id !== player.id) {
    return fail("Super admin accounts cannot be suspended from the panel.");
  }

  await batch([
    { sql: "UPDATE users SET status = ?, updated_at = ? WHERE id = ?", params: [status, nowIso(), playerId] },
    ...(status === "suspended" ? [{ sql: "DELETE FROM sessions WHERE user_id = ?", params: [playerId] }] : []),
  ]);

  await notifyUser({
    userId: playerId,
    title: status === "suspended" ? "Account suspended" : "Account restored",
    body:
      status === "suspended"
        ? "Your account has been suspended. Contact support for details."
        : "Your account is active again. Welcome back.",
    type: status === "suspended" ? "error" : "success",
  });

  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: status === "suspended" ? "player_suspended" : "player_restored",
    entityType: "user",
    entityId: playerId,
    meta: { name: player.full_name },
    ip: await getClientIp(),
  });

  revalidatePath("/admin/players");
  return succeed(status === "suspended" ? "Account suspended." : "Account restored.");
}

export async function changePlayerRoleAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user, error } = await guard("manage_roles");
  if (!user) return error;

  const playerId = String(formData.get("playerId") ?? "");
  const role = String(formData.get("role") ?? "") as Role;
  const allowed: Role[] = ["player", "tournament_manager", "payment_manager", "admin", "super_admin"];
  if (!allowed.includes(role)) return fail("Unknown role.");
  if (playerId === user.id) return fail("You cannot change your own role.");

  const target = await one<{ id: string; role: Role; email: string; full_name: string }>(
    "SELECT id, role, email, full_name FROM users WHERE id = ?",
    playerId
  );
  if (!target) return fail("Player not found.");

  await batch([
    { sql: "UPDATE users SET role = ?, updated_at = ? WHERE id = ?", params: [role, nowIso(), playerId] },
    ...(role === "player"
      ? []
      : [
          {
            sql: `INSERT INTO admin_roles (id, user_id, role, granted_by, created_at, revoked_at)
                  VALUES (?, ?, ?, ?, ?, NULL)`,
            params: [newId(), playerId, role === "super_admin" ? "super_admin" : role, user.id, nowIso()],
          },
        ]),
  ]);

  await notifyUser({
    userId: playerId,
    title: "Account role updated",
    body: `Your role is now ${role.replace(/_/g, " ")}.`,
    type: "info",
    link: "/admin",
  });

  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "player_role_changed",
    entityType: "user",
    entityId: playerId,
    meta: { from: target.role, to: role, email: target.email },
    ip: await getClientIp(),
  });

  revalidatePath("/admin/players");
  return succeed(`${target.full_name} is now ${role.replace(/_/g, " ")}.`);
}

export async function issueResetLinkAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user, error } = await guard("manage_players");
  if (!user) return error;

  const playerId = String(formData.get("playerId") ?? "");
  const target = await one<{ id: string; email: string; full_name: string }>(
    "SELECT id, email, full_name FROM users WHERE id = ?",
    playerId
  );
  if (!target) return fail("Player not found.");

  const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  const tokenHash = await sha256Hex(token);
  await execute(
    `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used_at, created_at)
     VALUES (?, ?, ?, ?, NULL, ?)`,
    newId(),
    target.id,
    tokenHash,
    Math.floor(Date.now() / 1000) + 60 * 60,
    nowIso()
  );

  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "password_reset_link_issued",
    entityType: "user",
    entityId: target.id,
  });

  return succeed(
    `Reset link for ${target.email} (valid 60 minutes): /reset-password?token=${token}`
  );
}

/* ------------------------------- content --------------------------------- */

export async function saveBannerAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user, error } = await guard("manage_content");
  if (!user) return error;

  const parsed = parseForm(bannerSchema, formData);
  if (!parsed.success) return fail("Check the banner details.", parsed.errors);

  const id = String(formData.get("id") ?? "");
  const active = formData.get("active") ? 1 : 0;
  const timestamp = nowIso();
  const existing = id
    ? await one<{ id: string; image_url: string | null }>(
        "SELECT id, image_url FROM homepage_banners WHERE id = ?",
        id
      )
    : null;

  let imageUrl = existing?.image_url ?? (formData.get("existingImage") as string | null) ?? null;
  const file = formData.get("image");
  if (file && typeof file !== "string" && file.size > 0) {
    try {
      const uploaded = await uploadImage(file, "banners", user.id);
      if (imageUrl) await deleteStoredFile(imageUrl);
      imageUrl = uploaded;
    } catch (uploadError) {
      if (uploadError instanceof UploadError) return fail(uploadError.message, { image: uploadError.message });
      throw uploadError;
    }
  }

  if (id) {
    await execute(
      `UPDATE homepage_banners SET title = ?, subtitle = ?, image_url = ?, cta_label = ?, cta_href = ?,
              badge = ?, active = ?, updated_at = ? WHERE id = ?`,
      parsed.data.title,
      parsed.data.subtitle || null,
      imageUrl,
      parsed.data.ctaLabel || null,
      parsed.data.ctaHref || null,
      parsed.data.badge || null,
      active,
      timestamp,
      id
    );
  } else {
    await execute(
      `INSERT INTO homepage_banners
         (id, title, subtitle, image_url, cta_label, cta_href, badge, active, sort_order, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      newId(),
      parsed.data.title,
      parsed.data.subtitle || null,
      imageUrl,
      parsed.data.ctaLabel || null,
      parsed.data.ctaHref || null,
      parsed.data.badge || null,
      active,
      timestamp,
      timestamp
    );
  }

  await logAudit({ actorId: user.id, actorEmail: user.email, action: "banner_saved", entityType: "banner", entityId: id || parsed.data.title });
  revalidatePath("/admin/banners");
  revalidatePath("/");
  return succeed("Banner saved.");
}

export async function deleteBannerAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user, error } = await guard("manage_content");
  if (!user) return error;
  const id = String(formData.get("id") ?? "");
  const banner = await one<{ id: string; image_url: string | null }>(
    "SELECT id, image_url FROM homepage_banners WHERE id = ?",
    id
  );
  if (!banner) return fail("Banner not found.");
  await execute("DELETE FROM homepage_banners WHERE id = ?", id);
  if (banner.image_url) await deleteStoredFile(banner.image_url);
  revalidatePath("/admin/banners");
  revalidatePath("/");
  return succeed("Banner removed.");
}

export async function saveVideoAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user, error } = await guard("manage_content");
  if (!user) return error;
  const parsed = parseForm(youtubeSchema, formData);
  if (!parsed.success) return fail("Check the video details.", parsed.errors);

  const id = String(formData.get("id") ?? "");
  const active = formData.get("active") ? 1 : 0;
  if (id) {
    await execute(
      "UPDATE youtube_videos SET title = ?, youtube_id = ?, active = ?, sort_order = ? WHERE id = ?",
      parsed.data.title,
      parsed.data.youtubeId,
      active,
      Number(formData.get("sortOrder") ?? 0) || 0,
      id
    );
  } else {
    await execute(
      `INSERT INTO youtube_videos (id, title, youtube_id, sort_order, active, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      newId(),
      parsed.data.title,
      parsed.data.youtubeId,
      Number(formData.get("sortOrder") ?? 0) || 0,
      active,
      nowIso()
    );
  }
  await logAudit({ actorId: user.id, actorEmail: user.email, action: "video_saved", entityType: "video", entityId: id || parsed.data.youtubeId });
  revalidatePath("/admin/banners");
  revalidatePath("/");
  return succeed("YouTube video saved.");
}

export async function deleteVideoAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user, error } = await guard("manage_content");
  if (!user) return error;
  await execute("DELETE FROM youtube_videos WHERE id = ?", String(formData.get("id") ?? ""));
  revalidatePath("/admin/banners");
  revalidatePath("/");
  return succeed("Video removed.");
}

export async function saveSponsorAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user, error } = await guard("manage_content");
  if (!user) return error;
  const parsed = parseForm(sponsorSchema, formData);
  if (!parsed.success) return fail("Check the sponsor details.", parsed.errors);

  const id = String(formData.get("id") ?? "");
  const active = formData.get("active") ? 1 : 0;
  let logoUrl = (formData.get("existingLogo") as string | null) ?? null;
  const file = formData.get("logo");
  if (file && typeof file !== "string" && file.size > 0) {
    try {
      logoUrl = await uploadImage(file, "sponsors", user.id);
    } catch (uploadError) {
      if (uploadError instanceof UploadError) return fail(uploadError.message, { logo: uploadError.message });
      throw uploadError;
    }
  }

  if (id) {
    await execute(
      "UPDATE sponsors SET name = ?, website_url = ?, tier = ?, logo_url = COALESCE(?, logo_url), active = ? WHERE id = ?",
      parsed.data.name,
      parsed.data.websiteUrl || null,
      parsed.data.tier || "partner",
      logoUrl,
      active,
      id
    );
  } else {
    await execute(
      `INSERT INTO sponsors (id, name, logo_url, website_url, tier, active, sort_order, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      newId(),
      parsed.data.name,
      logoUrl,
      parsed.data.websiteUrl || null,
      parsed.data.tier || "partner",
      active,
      nowIso()
    );
  }
  revalidatePath("/admin/banners");
  revalidatePath("/");
  return succeed("Sponsor saved.");
}

export async function deleteSponsorAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user, error } = await guard("manage_content");
  if (!user) return error;
  const id = String(formData.get("id") ?? "");
  const sponsor = await one<{ logo_url: string | null }>("SELECT logo_url FROM sponsors WHERE id = ?", id);
  await execute("DELETE FROM sponsors WHERE id = ?", id);
  if (sponsor?.logo_url) await deleteStoredFile(sponsor.logo_url);
  revalidatePath("/admin/banners");
  revalidatePath("/");
  return succeed("Sponsor removed.");
}

export async function broadcastAnnouncementAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { user, error } = await guard("manage_content");
  if (!user) return error;
  const title = String(formData.get("title") ?? "").trim();
  const body = String(formData.get("body") ?? "").trim();
  if (title.length < 3) return fail("Add a title for the announcement.");
  if (body.length < 3) return fail("Add a message body.");

  const players = await all<{ id: string }>(
    "SELECT id FROM users WHERE role = 'player' AND status = 'active' LIMIT 5000"
  );
  await notifyUsers(players.map((p) => p.id), {
    title: title.slice(0, 140),
    body: body.slice(0, 900),
    type: "info",
    link: "/notifications",
  });

  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "announcement_sent",
    entityType: "announcement",
    entityId: title,
    meta: { recipients: players.length },
  });

  revalidatePath("/admin");
  return succeed(`Announcement sent to ${players.length} players.`);
}

/* ------------------------------- settings -------------------------------- */

export async function saveSettingsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { user, error } = await guard("manage_settings");
  if (!user) return error;

  const entries: Array<[string, string]> = [
    ["site.support_email", String(formData.get("supportEmail") ?? "").trim()],
    ["site.discord_url", String(formData.get("discordUrl") ?? "").trim()],
    ["site.instagram_url", String(formData.get("instagramUrl") ?? "").trim()],
    ["site.youtube_main", String(formData.get("youtubeMain") ?? "").trim()],
    ["site.contact_phone", String(formData.get("contactPhone") ?? "").trim()],
    ["tournaments.registration_paused", formData.get("registrationPaused") ? "true" : "false"],
  ];

  for (const [key, value] of entries) {
    await setSetting(key, value);
  }

  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "settings_updated",
    entityType: "settings",
    entityId: "global",
    meta: { keys: entries.map(([key]) => key) },
  });

  revalidatePath("/admin/settings");
  revalidatePath("/");
  return succeed("Settings saved.");
}

/* -------------------------------- contact -------------------------------- */

export async function markContactHandledAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { user, error } = await guard("manage_content");
  if (!user) return error;
  const id = String(formData.get("id") ?? "");
  await execute("UPDATE contact_messages SET handled = 1 WHERE id = ?", id);
  revalidatePath("/admin");
  return succeed("Message marked as handled.");
}

/* --------------------------- tournament helpers -------------------------- */

export async function addParticipantNoteAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const { user, error } = await guard("manage_tournaments");
  if (!user) return error;
  const registrationId = String(formData.get("registrationId") ?? "");
  const note = String(formData.get("note") ?? "").slice(0, 400);
  await execute("UPDATE tournament_registrations SET notes = ?, updated_at = ? WHERE id = ?", note, nowIso(), registrationId);
  return succeed("Note saved.");
}

export async function getTeamSizeForFormat(mode: string): Promise<number> {
  return teamSizeFor(mode === "duo" ? "duo" : mode === "squad" ? "squad" : "solo");
}
