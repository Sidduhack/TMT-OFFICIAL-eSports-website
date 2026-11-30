"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { batch, execute, newId, nowIso, one } from "@/lib/db";
import {
  createSession,
  destroyAllSessions,
  destroyCurrentSession,
  getClientIp,
  getSessionUser,
  hashPassword,
  requireUser,
  sha256Hex,
  verifyPassword,
} from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { notifyUser } from "@/lib/notifications";
import { deleteStoredFile, uploadImage, UploadError } from "@/lib/files";
import { emailLayout, sendEmail } from "@/lib/email";
import { fail, isUniqueViolation, succeed, type ActionState } from "@/lib/action-state";
import {
  loginSchema,
  passwordChangeSchema,
  passwordRequestSchema,
  passwordResetSchema,
  parseForm,
  profileSchema,
  registerSchema,
} from "@/lib/validation";

const APP_URL = process.env.APP_URL || "https://ff.tmtofficial.in";
function safeNext(value: FormDataEntryValue | null): string {
  const next = typeof value === "string" ? value : "";
  if (!next.startsWith("/") || next.startsWith("//")) return "/dashboard";
  return next;
}

async function baseUrl(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.includes("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/* ------------------------------- register -------------------------------- */

export async function registerAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ip = (await getClientIp()) ?? "unknown";
  const limit = await rateLimit(`register:${ip}`, 6, 600);
  if (!limit.allowed) return fail("Too many sign-up attempts. Please try again in a few minutes.");

  const terms = formData.get("acceptTerms");
  const parsed = parseForm(registerSchema, formData);
  if (!parsed.success) return fail("Please fix the highlighted fields.", parsed.errors);
  if (!terms) return fail("You must accept the tournament rules and fair-play policy.");

  const { fullName, email, password, phone, freeFireName, freeFireUid } = parsed.data;

  if (String(formData.get("confirmPassword") ?? "") !== password) {
    return fail("Passwords do not match.", { confirmPassword: "Passwords do not match" });
  }

  const existing = await one<{ id: string }>("SELECT id FROM users WHERE email = ?", email);
  if (existing) return fail("An account with this email already exists.", { email: "Email already registered" });

  const uidTaken = await one<{ user_id: string }>(
    "SELECT user_id FROM player_profiles WHERE free_fire_uid = ?",
    freeFireUid
  );
  if (uidTaken) {
    return fail("This Free Fire UID is already linked to an account.", {
      freeFireUid: "UID already linked to another player",
    });
  }

  const userId = newId();
  const timestamp = nowIso();
  const passwordHash = await hashPassword(password);

  try {
    await batch([
      {
        sql: `INSERT INTO users (id, email, password_hash, full_name, phone, role, status, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, 'player', 'active', ?, ?)`,
        params: [userId, email, passwordHash, fullName, phone, timestamp, timestamp],
      },
      {
        sql: `INSERT INTO player_profiles
                (user_id, free_fire_name, free_fire_uid, discord_tag, state, bio, avatar_url, created_at, updated_at)
              VALUES (?, ?, ?, NULL, NULL, NULL, NULL, ?, ?)`,
        params: [userId, freeFireName, freeFireUid, timestamp, timestamp],
      },
      {
        sql: `INSERT INTO notifications (id, user_id, title, body, type, link, read_at, created_at)
              VALUES (?, ?, ?, ?, 'success', '/matches', NULL, ?)`,
        params: [
          newId(),
          userId,
          "Welcome to TMT OFFICIAL",
          "Your account is ready. Link your Free Fire ID, find a tournament and lock your slot.",
          timestamp,
        ],
      },
    ]);
  } catch (error) {
    if (isUniqueViolation(error)) {
      return fail("That email or Free Fire UID is already registered.");
    }
    throw error;
  }

  await createSession(userId);
  await logAudit({ actorId: userId, actorEmail: email, action: "account_created", entityType: "user", entityId: userId, ip });
  redirect("/dashboard");
}

/* -------------------------------- login ---------------------------------- */

export async function loginAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const ip = (await getClientIp()) ?? "unknown";
  const parsed = parseForm(loginSchema, formData);
  if (!parsed.success) return fail("Enter your email and password.", parsed.errors);

  const { email, password } = parsed.data;
  const limit = await rateLimit(`login:${ip}:${email}`, 8, 600);
  if (!limit.allowed) {
    return fail(`Too many attempts. Try again in ${Math.ceil(limit.retryAfterSeconds / 60)} minutes.`);
  }

  const user = await one<{
    id: string;
    email: string;
    password_hash: string;
    status: string;
    role: string;
    full_name: string;
  }>("SELECT id, email, password_hash, status, role, full_name FROM users WHERE email = ?", email);

  const genericError = "Email or password is incorrect.";
  if (!user) {
    // Constant-ish work factor so a missing account is not obviously faster.
    await hashPassword(password);
    return fail(genericError);
  }

  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    await logAudit({ actorEmail: email, action: "login_failed", entityType: "user", entityId: user.id, ip });
    return fail(genericError);
  }

  if (user.status === "suspended") {
    return fail("This account is suspended. Contact support@tmtofficial.in for help.");
  }

  const requestHeaders = await headers();
  const requestHost = (
    requestHeaders.get("x-forwarded-host") ??
    requestHeaders.get("host") ??
    ""
  ).split(",")[0].trim().split(":")[0].toLowerCase();
  const isAdminHost = requestHost === "admin.tmtofficial.in";
  const staffRoles = ["super_admin", "admin", "tournament_manager", "payment_manager"];
  if (isAdminHost && !staffRoles.includes(user.role)) {
    return fail("This account does not have staff access.");
  }

  await execute("UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?", nowIso(), nowIso(), user.id);
  await createSession(user.id);
  await logAudit({ actorId: user.id, actorEmail: user.email, action: "login_success", entityType: "user", entityId: user.id, ip });
  const next = safeNext(formData.get("next"));
  redirect(isAdminHost ? (next.startsWith("/admin") ? next : "/admin") : next);
}

export async function logoutAction(): Promise<void> {
  const user = await getSessionUser();
  await destroyCurrentSession();
  if (user) {
    await logAudit({ actorId: user.id, actorEmail: user.email, action: "logout", entityType: "user", entityId: user.id });
  }
  redirect("/");
}

/* --------------------------- password recovery --------------------------- */

export async function requestPasswordResetAction(
  _prev: ActionState,
  formData: FormData
): Promise<ActionState> {
  const ip = (await getClientIp()) ?? "unknown";
  const limit = await rateLimit(`reset:${ip}`, 5, 900);
  if (!limit.allowed) return fail("Too many reset requests. Please try again later.");

  const parsed = parseForm(passwordRequestSchema, formData);
  if (!parsed.success) return fail("Enter a valid email address.", parsed.errors);

  const user = await one<{ id: string; full_name: string; email: string }>(
    "SELECT id, full_name, email FROM users WHERE email = ?",
    parsed.data.email
  );

  const generic = "If that email is registered, a reset link has been generated.";

  if (user) {
    const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    const tokenHash = await sha256Hex(token);
    await execute(
      `INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at, used_at, created_at)
       VALUES (?, ?, ?, ?, NULL, ?)`,
      newId(),
      user.id,
      tokenHash,
      Math.floor(Date.now() / 1000) + 60 * 30,
      nowIso()
    );

    const link = `${APP_URL}/reset-password?token=${token}`;
    const emailSent = await sendEmail({
      to: user.email,
      subject: "Reset your TMT OFFICIAL password",
      html: emailLayout(
        "Password reset",
        `Hi ${user.full_name}, use the button below to choose a new password. This link expires in 30 minutes.`,
        { label: "Reset password", url: link }
      ),
    });
    if (!emailSent.sent) {
      // No email provider configured: keep the link server-side only.
      console.log(`[password-reset] ${user.email} -> ${link}`);
    }
    await logAudit({ actorId: user.id, actorEmail: user.email, action: "password_reset_requested", entityType: "user", entityId: user.id, ip });
  }

  return succeed(generic);
}

export async function resetPasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseForm(passwordResetSchema, formData);
  if (!parsed.success) return fail("Please fix the highlighted fields.", parsed.errors);

  const tokenHash = await sha256Hex(parsed.data.token);
  const row = await one<{ id: string; user_id: string; expires_at: number; used_at: string | null }>(
    "SELECT id, user_id, expires_at, used_at FROM password_reset_tokens WHERE token_hash = ?",
    tokenHash
  );
  if (!row || row.used_at || row.expires_at < Math.floor(Date.now() / 1000)) {
    return fail("This reset link is invalid or has expired. Request a new one.");
  }

  // Claim the token once before changing credentials. This prevents two
  // concurrent requests from reusing the same still-unconsumed reset link.
  const claimed = await execute(
    "UPDATE password_reset_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL AND expires_at >= ?",
    nowIso(),
    row.id,
    Math.floor(Date.now() / 1000)
  );
  if (claimed.changes === 0) {
    return fail("This reset link is invalid or has already been used. Request a new one.");
  }

  const passwordHash = await hashPassword(parsed.data.password);
  await batch([
    {
      sql: "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
      params: [passwordHash, nowIso(), row.user_id],
    },
    { sql: "DELETE FROM password_reset_tokens WHERE user_id = ?", params: [row.user_id] },
    { sql: "DELETE FROM sessions WHERE user_id = ?", params: [row.user_id] },
  ]);

  await logAudit({ actorId: row.user_id, action: "password_reset_completed", entityType: "user", entityId: row.user_id });
  return succeed("Password updated. You can sign in with your new password.");
}

/* ------------------------------- profile --------------------------------- */

export async function updateProfileAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = parseForm(profileSchema, formData);
  if (!parsed.success) return fail("Please fix the highlighted fields.", parsed.errors);

  const data = parsed.data;
  const uidTaken = await one<{ user_id: string }>(
    "SELECT user_id FROM player_profiles WHERE free_fire_uid = ? AND user_id <> ?",
    data.freeFireUid,
    user.id
  );
  if (uidTaken) return fail("That Free Fire UID belongs to another account.", { freeFireUid: "UID already linked" });

  const existing = await one<{ avatar_url: string | null }>(
    "SELECT avatar_url FROM player_profiles WHERE user_id = ?",
    user.id
  );

  let avatarUrl = existing?.avatar_url ?? null;
  const file = formData.get("avatar");
  if (file && typeof file !== "string" && file.size > 0) {
    try {
      const uploaded = await uploadImage(file, "avatars", user.id);
      if (avatarUrl) await deleteStoredFile(avatarUrl);
      avatarUrl = uploaded;
    } catch (error) {
      if (error instanceof UploadError) return fail(error.message, { avatar: error.message });
      throw error;
    }
  }

  const timestamp = nowIso();
  await batch([
    {
      sql: "UPDATE users SET full_name = ?, phone = ?, updated_at = ? WHERE id = ?",
      params: [data.fullName, data.phone || null, timestamp, user.id],
    },
    {
      sql: `UPDATE player_profiles
               SET free_fire_name = ?, free_fire_uid = ?, discord_tag = ?, state = ?, bio = ?,
                   avatar_url = ?, updated_at = ?
             WHERE user_id = ?`,
      params: [
        data.freeFireName,
        data.freeFireUid,
        data.discordTag || null,
        data.state || null,
        data.bio || null,
        avatarUrl,
        timestamp,
        user.id,
      ],
    },
  ]);

  revalidatePath("/profile");
  revalidatePath("/dashboard");
  await notifyUser({ userId: user.id, title: "Profile updated", body: "Your player profile has been saved.", type: "success" });
  return succeed("Profile saved.");
}

export async function changePasswordAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireUser();
  const parsed = parseForm(passwordChangeSchema, formData);
  if (!parsed.success) return fail("Please fix the highlighted fields.", parsed.errors);

  const row = await one<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = ?", user.id);
  if (!row) return fail("Account not found.");
  const valid = await verifyPassword(parsed.data.currentPassword, row.password_hash);
  if (!valid) return fail("Your current password is incorrect.", { currentPassword: "Incorrect password" });

  const passwordHash = await hashPassword(parsed.data.newPassword);
  await execute("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?", passwordHash, nowIso(), user.id);
  await destroyAllSessions(user.id);
  await createSession(user.id);
  await logAudit({ actorId: user.id, actorEmail: user.email, action: "password_changed", entityType: "user", entityId: user.id });
  return succeed("Password changed. Other devices have been signed out.");
}
