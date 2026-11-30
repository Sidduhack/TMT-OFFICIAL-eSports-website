"use server";

import { redirect } from "next/navigation";
import { batch, getEnv, newId, nowIso, one } from "@/lib/db";
import { createSession, getClientIp, hashPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { fail, type ActionState } from "@/lib/action-state";
import { parseForm, registerSchema } from "@/lib/validation";

export async function hasAnyUser(): Promise<boolean> {
  const row = await one<{ count: number }>("SELECT COUNT(*) AS count FROM users");
  return (row?.count ?? 0) > 0;
}

/**
 * One-time Super Admin bootstrap.
 *
 * Allowed only when the users table is empty. If SETUP_TOKEN is configured the
 * token must match, which lets an operator lock down first-run setup on a public
 * deployment. No default credentials exist anywhere in the codebase.
 */
export async function createSuperAdminAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const existing = await one<{ count: number }>("SELECT COUNT(*) AS count FROM users");
  if ((existing?.count ?? 0) > 0) {
    return fail("Setup has already been completed. Sign in with your administrator account.");
  }

  const env = await getEnv();
  if (!env.SETUP_TOKEN) return fail("Setup token is required but not configured. Ask the administrator to set SETUP_TOKEN.", { setupToken: "Missing configuration" });
  const provided = String(formData.get("setupToken") ?? "");
  if (provided !== env.SETUP_TOKEN) return fail("Invalid setup token.", { setupToken: "Invalid token" });

  const parsed = parseForm(registerSchema, formData);
  if (!parsed.success) return fail("Please fix the highlighted fields.", parsed.errors);

  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");
  if (password !== confirm) return fail("Passwords do not match.", { confirmPassword: "Passwords do not match" });

  const userId = newId();
  const timestamp = nowIso();
  const passwordHash = await hashPassword(password);

  await batch([
    {
      sql: `INSERT INTO users (id, email, password_hash, full_name, phone, role, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 'super_admin', 'active', ?, ?)`,
      params: [userId, parsed.data.email, passwordHash, parsed.data.fullName, parsed.data.phone, timestamp, timestamp],
    },
    {
      sql: `INSERT INTO player_profiles
              (user_id, free_fire_name, free_fire_uid, discord_tag, state, bio, avatar_url, created_at, updated_at)
            VALUES (?, ?, ?, NULL, NULL, NULL, NULL, ?, ?)`,
      params: [userId, parsed.data.freeFireName, parsed.data.freeFireUid, timestamp, timestamp],
    },
    {
      sql: `INSERT INTO admin_roles (id, user_id, role, granted_by, created_at, revoked_at)
            VALUES (?, ?, 'super_admin', NULL, ?, NULL)`,
      params: [newId(), userId, timestamp],
    },
  ]);

  await logAudit({
    actorId: userId,
    actorEmail: parsed.data.email,
    action: "super_admin_bootstrapped",
    entityType: "user",
    entityId: userId,
    ip: await getClientIp(),
  });

  await createSession(userId);
  redirect("/admin");
}
