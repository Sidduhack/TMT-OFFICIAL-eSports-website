/**
 * payment-verify — the only place a manual payment becomes a confirmed seat.
 *
 * Two databases are involved, so this is a saga:
 *   1. review_payment()        payments project   (idempotent on tran_id)
 *   2. confirm_registration()  tournaments project (idempotent by status)
 *   3. on step 2 failure: revert_payment() -> 'under_review', audited
 *
 * Approving twice with the same tranId returns already_processed: true and
 * sends no second email.
 */

import { verifyInternalRequest, HttpError } from "../_shared/auth.ts";
import { clients } from "../_shared/clients.ts";
import { handle, json, readJson } from "../_shared/http.ts";
import { requireEnv } from "../_shared/env.ts";
import { sendEmail, writeAudit } from "../_shared/audit.ts";

type Payload = {
  paymentId: string;
  decision: "approved" | "rejected";
  actorId: string;
  actorEmail?: string;
  actorRole?: string;
  note?: string;
  tranId?: string;
  ip?: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(
  handle(async (req) => {
    const { raw, body } = await readJson<Payload>(req);
    await verifyInternalRequest(req, raw, requireEnv("TMT_INTERNAL_KEY"));

    if (!body?.paymentId || !UUID.test(body.paymentId)) {
      throw new HttpError(400, "invalid_payment_id");
    }
    if (body.decision !== "approved" && body.decision !== "rejected") {
      throw new HttpError(400, "invalid_decision");
    }
    if (!body.actorId || !UUID.test(body.actorId)) {
      throw new HttpError(400, "invalid_actor");
    }

    const db = clients();

    const { data: payment, error: payError } = await db.payments
      .from("payments")
      .select("id, user_id, registration_id, player_email, tournament_title, tournament_slug, amount, status")
      .eq("id", body.paymentId)
      .maybeSingle();

    if (payError) throw new HttpError(500, `payment_lookup_failed:${payError.message}`);
    if (!payment) throw new HttpError(404, "payment_not_found");

    const { data: reviewed, error: reviewError } = await db.payments.rpc("review_payment", {
      p_payment_id: body.paymentId,
      p_decision: body.decision,
      p_actor_id: body.actorId,
      p_note: body.note ?? null,
      p_tran_id: body.tranId ?? null,
    });

    if (reviewError) {
      const blocked = reviewError.message.includes("payment_already_settled");
      throw new HttpError(blocked ? 409 : 500, `review_failed:${reviewError.message}`);
    }

    const result = Array.isArray(reviewed) ? reviewed[0] : reviewed;
    if (!result) throw new HttpError(500, "review_returned_nothing");

    if (result.already_processed) {
      return json({ ok: true, alreadyProcessed: true, status: result.status });
    }

    // Rejected: nothing to confirm, just record and notify.
    if (body.decision === "rejected") {
      await notifyPlayer({
        userId: payment.user_id,
        email: payment.player_email,
        title: `Payment not verified — ${payment.tournament_title}`,
        body:
          body.note?.trim() ||
          "We could not verify your payment proof. Please re-upload a clear screenshot of the UPI transfer.",
        type: "warning",
        link: "/dashboard/payments",
        subject: `TMT OFFICIAL: payment not verified for ${payment.tournament_title}`,
      });

      await writeAudit({
        actorId: body.actorId,
        actorEmail: body.actorEmail,
        actorRole: body.actorRole,
        action: "payment.rejected",
        entityType: "payment",
        entityId: body.paymentId,
        meta: { note: body.note ?? null, amount: payment.amount },
        ip: body.ip,
      });

      return json({ ok: true, status: result.status });
    }

    // Approved: confirm the seat in the tournaments project.
    const { data: confirmed, error: confirmError } = await db.tournaments.rpc(
      "confirm_registration",
      { p_registration_id: payment.registration_id, p_payment_id: body.paymentId },
    );

    if (confirmError) {
      const { error: revertError } = await db.payments.rpc("revert_payment", {
        p_payment_id: body.paymentId,
        p_note: `auto-reverted: ${confirmError.message}`,
        p_tran_id: body.tranId ? `${body.tranId}:revert` : null,
      });

      await writeAudit({
        actorId: body.actorId,
        actorEmail: body.actorEmail,
        actorRole: body.actorRole,
        action: "payment.confirm_failed",
        entityType: "payment",
        entityId: body.paymentId,
        meta: {
          error: confirmError.message,
          reverted: !revertError,
          registrationId: payment.registration_id,
        },
        ip: body.ip,
      });

      throw new HttpError(502, "registration_confirm_failed");
    }

    const seat = Array.isArray(confirmed) ? confirmed[0] : confirmed;

    await notifyPlayer({
      userId: payment.user_id,
      email: payment.player_email,
      title: `Seat confirmed — ${payment.tournament_title}`,
      body: `Your payment was verified${seat?.slot_no ? ` and your slot is #${seat.slot_no}` : ""}. Room credentials unlock on the tournament page before the match.`,
      type: "success",
      link: `/tournaments/${payment.tournament_slug ?? ""}`,
      subject: `TMT OFFICIAL: you are confirmed for ${payment.tournament_title}`,
    });

    await writeAudit({
      actorId: body.actorId,
      actorEmail: body.actorEmail,
      actorRole: body.actorRole,
      action: "payment.approved",
      entityType: "payment",
      entityId: body.paymentId,
      meta: {
        amount: payment.amount,
        registrationId: payment.registration_id,
        slotNo: seat?.slot_no ?? null,
      },
      ip: body.ip,
    });

    return json({ ok: true, status: result.status, slotNo: seat?.slot_no ?? null });
  }),
);

async function notifyPlayer(input: {
  userId: string;
  email: string;
  title: string;
  body: string;
  type: "success" | "warning" | "info";
  link: string;
  subject: string;
}): Promise<void> {
  const db = clients();

  const { error } = await db.content.from("notifications").insert({
    user_id: input.userId,
    title: input.title,
    body: input.body,
    type: input.type,
    link: input.link,
  });
  if (error) console.error("[tmt-edge] notification insert failed", error.message);

  await sendEmail({
    to: input.email,
    subject: input.subject,
    html: `<p>${escapeHtml(input.body)}</p>`,
    text: input.body,
  }).catch((error) => console.error("[tmt-edge] email failed", error));
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
