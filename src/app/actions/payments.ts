"use server";

import { revalidatePath } from "next/cache";
import { all, batch, execute, newId, nowIso, one } from "@/lib/db";
import { getClientIp, requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { notifyUser, notifyUsers } from "@/lib/notifications";
import { uploadImage, UploadError } from "@/lib/files";
import { getSessionUser } from "@/lib/auth";
import { fail, succeed, type ActionState } from "@/lib/action-state";
import { parseForm, paymentSchema } from "@/lib/validation";

export async function submitPaymentProofAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  return fail("Payments are disabled while TMT OFFICIAL is running free matches only.");
  const user = await requireUser();
  const registrationId = String(formData.get("registrationId") ?? "");

  const registration = await one<{
    id: string;
    user_id: string;
    team_id: string | null;
    tournament_id: string;
    status: string;
    title: string;
    slug: string;
    entry_fee: number;
  }>(
    `SELECT r.id, r.user_id, r.team_id, r.tournament_id, r.status,
            t.title, t.slug, t.entry_fee
       FROM tournament_registrations r
       JOIN tournaments t ON t.id = r.tournament_id
      WHERE r.id = ?`,
    registrationId
  );
  if (!registration) return fail("Registration not found.");

  const isCaptain = registration.user_id === user.id;
  const isLeader = registration.team_id
    ? Boolean(
        await one<{ id: string }>("SELECT id FROM teams WHERE id = ? AND leader_id = ?", registration.team_id, user.id)
      )
    : false;
  if (!isCaptain && !isLeader) return fail("You cannot submit payment for this registration.");

  if (!["pending_payment", "rejected"].includes(registration.status)) {
    return fail("This registration is not awaiting payment.");
  }
  if (registration.entry_fee <= 0) return fail("This tournament is free — no payment is required.");

  const parsed = parseForm(paymentSchema, formData);
  if (!parsed.success) return fail("Check the payment details.", parsed.errors);

  const file = formData.get("screenshot");
  if (!file || typeof file === "string" || file.size === 0) {
    return fail("Upload a screenshot of the completed transaction.", {
      screenshot: "Transaction screenshot is required",
    });
  }

  let screenshotUrl: string;
  try {
    screenshotUrl = await uploadImage(file, "payments", user.id);
  } catch (error) {
    if (error instanceof UploadError) return fail(error.message, { screenshot: error.message });
    throw error;
  }

  const paymentId = newId();
  const timestamp = nowIso();
  await batch([
    {
      sql: `INSERT INTO payments
              (id, registration_id, user_id, amount, method, reference, screenshot_url, status,
               admin_note, reviewed_by, reviewed_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'under_review', NULL, NULL, NULL, ?, ?)`,
      params: [
        paymentId,
        registration.id,
        user.id,
        registration.entry_fee,
        parsed.data.method,
        parsed.data.reference,
        screenshotUrl,
        timestamp,
        timestamp,
      ],
    },
    {
      sql: "UPDATE tournament_registrations SET status = 'under_review', updated_at = ? WHERE id = ?",
      params: [timestamp, registration.id],
    },
  ]);

  const reviewers = await all<{ id: string }>(
    "SELECT id FROM users WHERE role IN ('payment_manager','admin','super_admin') AND status = 'active'"
  );
  await notifyUsers(
    reviewers.map((r) => r.id),
    {
      title: "Payment proof submitted",
      body: `${user.fullName} submitted ₹${registration.entry_fee} for ${registration.title} (ref ${parsed.data.reference}).`,
      type: "info",
      link: "/admin/payments",
    }
  );

  await notifyUser({
    userId: user.id,
    title: "Payment under review",
    body: "We received your payment proof. Your slot is confirmed after the payments team verifies it.",
    type: "info",
    link: "/my-matches",
  });

  await logAudit({
    actorId: user.id,
    actorEmail: user.email,
    action: "payment_proof_submitted",
    entityType: "payment",
    entityId: paymentId,
    meta: { registrationId: registration.id, reference: parsed.data.reference },
    ip: await getClientIp(),
  });

  revalidatePath("/my-matches");
  revalidatePath(`/matches/${registration.slug}`);
  revalidatePath("/admin/payments");
  return succeed("Payment proof submitted. You will be notified once it is reviewed.");
}

export async function reviewPaymentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return fail("Payment review is disabled while TMT OFFICIAL is running free matches only.");
  const staff = await getSessionUser();
  if (!staff) return fail("Sign in to continue.");
  if (!can(staff.role, "manage_payments")) return fail("You do not have permission to review payments.");

  const paymentId = String(formData.get("paymentId") ?? "");
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("adminNote") ?? "").slice(0, 500);

  if (!["approve", "reject", "refund"].includes(decision)) return fail("Unknown decision.");

  const payment = await one<{
    id: string;
    registration_id: string;
    user_id: string;
    amount: number;
    status: string;
    reference: string;
    registration_status: string;
    tournament_id: string;
    title: string;
    slug: string;
    team_id: string | null;
  }>(
    `SELECT p.id, p.registration_id, p.user_id, p.amount, p.status, p.reference,
            r.status AS registration_status, r.tournament_id, t.title, t.slug, r.team_id
       FROM payments p
       JOIN tournament_registrations r ON r.id = p.registration_id
       JOIN tournaments t ON t.id = r.tournament_id
      WHERE p.id = ?`,
    paymentId
  );
  if (!payment) return fail("Payment not found.");
  if (!["pending", "under_review"].includes(payment.status)) {
    return fail("This payment has already been processed.");
  }
  if (decision === "reject" && !note) {
    return fail("Add a short note explaining the rejection so the player can fix it.");
  }

  const timestamp = nowIso();
  const members = payment.team_id
    ? await all<{ user_id: string }>("SELECT user_id FROM team_members WHERE team_id = ?", payment.team_id)
    : [];
  const recipients = [payment.user_id, ...members.map((m) => m.user_id)];

  if (decision === "approve") {
    await batch([
      {
        sql: `UPDATE payments SET status = 'approved', admin_note = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
               WHERE id = ?`,
        params: [note || null, staff.id, timestamp, timestamp, payment.id],
      },
      {
        sql: "UPDATE tournament_registrations SET status = 'confirmed', updated_at = ? WHERE id = ?",
        params: [timestamp, payment.registration_id],
      },
      {
        sql: `UPDATE tournament_registrations
                 SET slot_no = (SELECT COUNT(*) FROM tournament_registrations
                                 WHERE tournament_id = ? AND status = 'confirmed' AND id <> ?) + 1
               WHERE id = ?`,
        params: [payment.tournament_id, payment.registration_id, payment.registration_id],
      },
    ]);

    await notifyUsers(recipients, {
      title: "Payment approved — slot confirmed",
      body: `Your ₹${payment.amount} entry for ${payment.title} is verified. Room details will appear before the match.`,
      type: "success",
      link: `/matches/${payment.slug}`,
    });
  } else if (decision === "reject") {
    await batch([
      {
        sql: `UPDATE payments SET status = 'rejected', admin_note = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
               WHERE id = ?`,
        params: [note, staff.id, timestamp, timestamp, payment.id],
      },
      {
        sql: "UPDATE tournament_registrations SET status = 'rejected', updated_at = ? WHERE id = ?",
        params: [timestamp, payment.registration_id],
      },
    ]);
    await notifyUsers(recipients, {
      title: "Payment rejected",
      body: `We could not verify your payment for ${payment.title}. Reason: ${note}. You can submit a new reference from your match page.`,
      type: "error",
      link: "/my-matches",
    });
  } else {
    await batch([
      {
        sql: `UPDATE payments SET status = 'refunded', admin_note = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
               WHERE id = ?`,
        params: [note || null, staff.id, timestamp, timestamp, payment.id],
      },
      {
        sql: "UPDATE tournament_registrations SET status = 'cancelled', slot_no = NULL, updated_at = ? WHERE id = ?",
        params: [timestamp, payment.registration_id],
      },
    ]);
    await notifyUsers(recipients, {
      title: "Entry refunded",
      body: `Your entry for ${payment.title} has been cancelled and marked for a manual refund of ₹${payment.amount}.`,
      type: "warning",
      link: "/my-matches",
    });
  }

  await logAudit({
    actorId: staff.id,
    actorEmail: staff.email,
    action: `payment_${decision}d`,
    entityType: "payment",
    entityId: payment.id,
    meta: { reference: payment.reference, amount: payment.amount, note },
    ip: await getClientIp(),
  });

  revalidatePath("/admin/payments");
  revalidatePath("/admin");
  revalidatePath("/my-matches");
  return succeed(decision === "approve" ? "Payment approved and slot confirmed." : "Payment updated.");
}

export async function markNotificationsReadAction(): Promise<ActionState> {
  const user = await requireUser();
  await execute(
    "UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL",
    nowIso(),
    user.id
  );
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
  return succeed("All notifications marked as read.");
}
