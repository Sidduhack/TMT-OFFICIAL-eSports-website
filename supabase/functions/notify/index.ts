/**
 * notify — one place for outbound email plus the matching in-app notification.
 *
 * Used for password resets, team invitations and admin broadcasts. Kept
 * separate from payment-verify so the email provider key and the payment
 * decision key never live in the same function.
 */

import { HttpError, verifyInternalRequest } from "../_shared/auth.ts";
import { clients } from "../_shared/clients.ts";
import { handle, json, readJson } from "../_shared/http.ts";
import { requireEnv } from "../_shared/env.ts";
import { sendEmail, writeAudit } from "../_shared/audit.ts";

type Payload = {
  to: string;
  subject: string;
  html: string;
  text?: string;
  userId?: string;
  notification?: {
    title: string;
    body: string;
    type?: "info" | "success" | "warning" | "error";
    link?: string;
  };
  actorId?: string;
};

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(
  handle(async (req) => {
    const { raw, body } = await readJson<Payload>(req);
    await verifyInternalRequest(req, raw, requireEnv("TMT_INTERNAL_KEY"));

    if (!EMAIL.test(body?.to ?? "")) throw new HttpError(400, "invalid_email");
    if (!body.subject || body.subject.length > 200) throw new HttpError(400, "invalid_subject");
    if (!body.html || body.html.length > 40_000) throw new HttpError(400, "invalid_html");

    const db = clients();
    let notificationId: string | null = null;

    if (body.userId) {
      if (!UUID.test(body.userId)) throw new HttpError(400, "invalid_user_id");
      if (body.notification) {
        const { data, error } = await db.content
          .from("notifications")
          .insert({
            user_id: body.userId,
            title: body.notification.title,
            body: body.notification.body ?? "",
            type: body.notification.type ?? "info",
            link: body.notification.link ?? null,
          })
          .select("id")
          .single();
        if (error) throw new HttpError(500, `notification_failed:${error.message}`);
        notificationId = data?.id ?? null;
      }
    }

    const sent = await sendEmail({
      to: body.to,
      subject: body.subject,
      html: body.html,
      text: body.text,
    });

    await writeAudit({
      actorId: body.actorId ?? null,
      action: "notification.sent",
      entityType: "user",
      entityId: body.userId ?? null,
      meta: { subject: body.subject, emailSent: sent, notificationId },
    });

    return json({ ok: true, sent, notificationId });
  }),
);
