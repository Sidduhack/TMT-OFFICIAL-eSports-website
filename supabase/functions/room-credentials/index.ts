/**
 * room-credentials — the only path that returns a room code.
 *
 * The room code is never selected by the Next.js server directly: this
 * function checks confirmation + publication inside the tournaments database
 * (can_see_room), records the reveal, writes an audit entry and only then
 * returns the secret. A player who is merely registered, or whose payment is
 * still under review, gets 403.
 */

import { HttpError, verifyInternalRequest } from "../_shared/auth.ts";
import { clients } from "../_shared/clients.ts";
import { handle, json, readJson } from "../_shared/http.ts";
import { requireEnv } from "../_shared/env.ts";
import { writeAudit } from "../_shared/audit.ts";

type Payload = {
  tournamentId: string;
  userId: string;
  actorRole?: string;
  ip?: string;
  userAgent?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(
  handle(async (req) => {
    const { raw, body } = await readJson<Payload>(req);
    await verifyInternalRequest(req, raw, requireEnv("TMT_INTERNAL_KEY"));

    if (!UUID.test(body?.tournamentId ?? "")) throw new HttpError(400, "invalid_tournament_id");
    if (!UUID.test(body?.userId ?? "")) throw new HttpError(400, "invalid_user_id");

    const db = clients();

    const { data: allowed, error: checkError } = await db.tournaments.rpc("can_see_room", {
      p_user_id: body.userId,
      p_tournament_id: body.tournamentId,
    });

    if (checkError) throw new HttpError(500, `room_check_failed:${checkError.message}`);
    if (allowed !== true) {
      await writeAudit({
        actorId: body.userId,
        actorRole: body.actorRole,
        action: "room.credentials_denied",
        entityType: "tournament",
        entityId: body.tournamentId,
        ip: body.ip,
        userAgent: body.userAgent,
      });
      throw new HttpError(403, "not_confirmed");
    }

    const { data: room, error: roomError } = await db.tournaments
      .from("match_rooms")
      .select("room_code, room_password, instructions, published_at, updated_at")
      .eq("tournament_id", body.tournamentId)
      .maybeSingle();

    if (roomError) throw new HttpError(500, `room_lookup_failed:${roomError.message}`);
    if (!room) throw new HttpError(404, "room_not_published");

    const { error: revealError } = await db.tournaments
      .from("match_room_reveals")
      .insert({ tournament_id: body.tournamentId, user_id: body.userId, ip: body.ip ?? null });
    if (revealError) console.error("[tmt-edge] reveal insert failed", revealError.message);

    await writeAudit({
      actorId: body.userId,
      actorRole: body.actorRole,
      action: "room.credentials_revealed",
      entityType: "tournament",
      entityId: body.tournamentId,
      ip: body.ip,
      userAgent: body.userAgent,
    });

    return json({
      ok: true,
      room: {
        code: room.room_code,
        password: room.room_password,
        instructions: room.instructions,
        publishedAt: room.published_at,
        updatedAt: room.updated_at,
      },
    });
  }),
);
