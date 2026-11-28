"use server";

import { all, execute, newId, nowIso } from "@/lib/db";
import { getClientIp } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { notifyUsers } from "@/lib/notifications";
import { fail, succeed, type ActionState } from "@/lib/action-state";
import { contactSchema, parseForm } from "@/lib/validation";

export async function sendContactMessageAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ip = (await getClientIp()) ?? "unknown";
  const limit = await rateLimit(`contact:${ip}`, 4, 600);
  if (!limit.allowed) return fail("Too many messages from this network. Please try again later.");

  const parsed = parseForm(contactSchema, formData);
  if (!parsed.success) return fail("Please fix the highlighted fields.", parsed.errors);

  const honeypot = String(formData.get("company") ?? "");
  if (honeypot.trim().length > 0) return succeed("Message received.");

  await execute(
    `INSERT INTO contact_messages (id, name, email, subject, message, handled, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
    newId(),
    parsed.data.name,
    parsed.data.email,
    parsed.data.subject,
    parsed.data.message,
    nowIso()
  );

  const admins = await all<{ id: string }>(
    "SELECT id FROM users WHERE role IN ('admin','super_admin') AND status = 'active'"
  );
  await notifyUsers(
    admins.map((a) => a.id),
    {
      title: "New contact message",
      body: `${parsed.data.name}: ${parsed.data.subject}`,
      type: "info",
      link: "/admin",
    }
  );

  return succeed("Message sent. The team usually replies within 48 hours.");
}
