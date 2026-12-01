"use server";

import { getClientIp, getSessionUser } from "@/lib/auth";
import { logAuditRequired } from "@/lib/audit";
import { getRoom, getRoomAccess, getTournamentById } from "@/lib/queries";

export type RoomCredentialResult = {
  ok: boolean;
  message?: string;
  roomCode?: string;
  roomPassword?: string;
  instructions?: string | null;
};

/**
 * Room credentials never appear in page HTML. They are released by this
 * authorised server action only, for confirmed participants, and every release
 * is written to the audit log.
 */
export async function fetchRoomCredentials(tournamentId: string): Promise<RoomCredentialResult> {
  const user = await getSessionUser();
  if (!user) return { ok: false, message: "Sign in to view room credentials." };

  const tournament = await getTournamentById(tournamentId);
  if (!tournament) return { ok: false, message: "Tournament not found." };

  const access = await getRoomAccess(tournamentId, user.id);
  const isStaff = ["admin", "super_admin", "tournament_manager"].includes(user.role);
  if (!access.authorized && !isStaff) {
    return {
      ok: false,
      message:
        access.registration?.status === "under_review" || access.registration?.status === "pending_payment"
          ? "Your slot is awaiting payment verification."
          : "Only confirmed participants can view room credentials.",
    };
  }

  const room = await getRoom(tournamentId);
  if (!room || !room.published || !room.room_code || !room.room_password) {
    return { ok: false, message: "The organisers have not published room details yet." };
  }
  if (["cancelled", "draft"].includes(tournament.status)) {
    return { ok: false, message: "Room details are unavailable for this tournament." };
  }

  await logAuditRequired({
    actorId: user.id,
    actorEmail: user.email,
    action: "room_credentials_viewed",
    entityType: "tournament",
    entityId: tournamentId,
    meta: {
      accessType: isStaff ? "staff" : access.viaTeam ? "team_participant" : "participant",
      actorRole: user.role,
      viaTeam: access.viaTeam,
      tournament: tournament.title,
    },
    ip: await getClientIp(),
  });

  return {
    ok: true,
    roomCode: room.room_code,
    roomPassword: room.room_password,
    instructions: room.instructions,
  };
}
