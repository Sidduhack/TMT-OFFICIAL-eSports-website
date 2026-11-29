/**
 * upload-url — signed upload URL for payment proof screenshots.
 *
 * The bucket is private, so the browser never receives a storage key. The
 * server asks for a path scoped to the player and the registration, the
 * browser PUTs the file straight to Storage, and only a short-lived signed
 * download URL (minted after an ownership check) ever renders the image.
 */

import { HttpError, verifyInternalRequest } from "../_shared/auth.ts";
import { clients } from "../_shared/clients.ts";
import { handle, json, readJson } from "../_shared/http.ts";
import { requireEnv } from "../_shared/env.ts";
import { writeAudit } from "../_shared/audit.ts";

type Payload = {
  userId: string;
  registrationId: string;
  contentType: string;
  actorRole?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

Deno.serve(
  handle(async (req) => {
    const { raw, body } = await readJson<Payload>(req);
    await verifyInternalRequest(req, raw, requireEnv("TMT_INTERNAL_KEY"));

    if (!UUID.test(body?.userId ?? "")) throw new HttpError(400, "invalid_user_id");
    if (!UUID.test(body?.registrationId ?? "")) throw new HttpError(400, "invalid_registration_id");

    const ext = EXTENSIONS[body.contentType];
    if (!ext) throw new HttpError(415, "unsupported_type");

    const path = `${body.userId}/${body.registrationId}-${Date.now()}.${ext}`;
    const db = clients();

    const { data, error } = await db.payments.storage
      .from("payment-proofs")
      .createSignedUploadUrl(path, { upsert: false });

    if (error || !data) {
      throw new HttpError(500, `sign_failed:${error?.message ?? "unknown"}`);
    }

    await writeAudit({
      actorId: body.userId,
      actorRole: body.actorRole,
      action: "payment.proof_upload_issued",
      entityType: "registration",
      entityId: body.registrationId,
      meta: { path, contentType: body.contentType },
    });

    return json({ ok: true, path, token: data.token, signedUrl: data.signedUrl });
  }),
);
