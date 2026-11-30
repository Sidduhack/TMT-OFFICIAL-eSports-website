"use server";

import { execute, nowIso } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { fail, succeed, type ActionState } from "@/lib/action-state";

export async function submitPaymentProofAction(
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  return fail("Payments are disabled while TMT OFFICIAL is running free matches only.");
}

export async function reviewPaymentAction(
  _prev: ActionState,
  _formData: FormData
): Promise<ActionState> {
  return fail("Payment review is disabled while TMT OFFICIAL is running free matches only.");
}

export async function markNotificationsReadAction(): Promise<ActionState> {
  const user = await requireUser();
  await execute(
    "UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL",
    nowIso(),
    user.id
  );
  return succeed("Notifications marked as read.");
}
