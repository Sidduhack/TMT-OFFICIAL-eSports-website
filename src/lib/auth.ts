import { cookies, headers } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import { execute, one } from "./db";
import type { Role, SessionUser } from "./types";

export const SESSION_COOKIE = "tmt_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14; // 14 days
const PBKDF2_ITERATIONS = 150_000;

/* ------------------------------- encoding ------------------------------- */

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function randomToken(bytes = 32): string {
  return toBase64(crypto.getRandomValues(new Uint8Array(bytes)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/* ------------------------------ passwords ------------------------------- */

async function derive(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: salt as unknown as BufferSource, iterations, hash: "SHA-256" },
    key,
    256
  );
  return new Uint8Array(bits);
}

/** PBKDF2-SHA256 — salted, 150k iterations. Format: pbkdf2$iterations$salt$hash */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const derived = await derive(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${toBase64(salt)}$${toBase64(derived)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const [scheme, iterationsRaw, saltRaw, hashRaw] = stored.split("$");
    if (scheme !== "pbkdf2") return false;
    const iterations = Number.parseInt(iterationsRaw, 10);
    if (!Number.isFinite(iterations) || iterations < 10_000) return false;
    const derived = await derive(password, fromBase64(saltRaw), iterations);
    return constantTimeEqual(derived, fromBase64(hashRaw));
  } catch {
    return false;
  }
}

/* ------------------------------- sessions -------------------------------- */

type SessionJoinRow = {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  status: "active" | "suspended";
  phone: string | null;
  avatar_url: string | null;
  free_fire_name: string | null;
  free_fire_uid: string | null;
};

export async function createSession(userId: string): Promise<void> {
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const now = Math.floor(Date.now() / 1000);
  const reqHeaders = await headers();
  const ip = reqHeaders.get("cf-connecting-ip") ?? reqHeaders.get("x-forwarded-for") ?? null;
  const userAgent = reqHeaders.get("user-agent")?.slice(0, 300) ?? null;

  await execute(
    `INSERT INTO sessions (token_hash, user_id, created_at, expires_at, ip, user_agent)
     VALUES (?, ?, ?, ?, ?, ?)`,
    tokenHash,
    userId,
    now,
    now + SESSION_TTL_SECONDS,
    ip,
    userAgent
  );

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function destroyCurrentSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await execute("DELETE FROM sessions WHERE token_hash = ?", await sha256Hex(token));
  }
  store.delete(SESSION_COOKIE);
}

/** Invalidates every other device for a user (used after password changes). */
export async function destroyAllSessions(userId: string): Promise<void> {
  await execute("DELETE FROM sessions WHERE user_id = ?", userId);
}

export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const row = await one<SessionJoinRow>(
    `SELECT u.id, u.email, u.full_name, u.role, u.status, u.phone,
            p.avatar_url, p.free_fire_name, p.free_fire_uid
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN player_profiles p ON p.user_id = u.id
      WHERE s.token_hash = ? AND s.expires_at > ?`,
    await sha256Hex(token),
    Math.floor(Date.now() / 1000)
  );

  if (!row || row.status !== "active") return null;

  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    status: row.status,
    phone: row.phone,
    avatarUrl: row.avatar_url,
    freeFireName: row.free_fire_name,
    freeFireUid: row.free_fire_uid,
  };
});

/* ------------------------------ authorisation ---------------------------- */

/** Page-level guard: redirects anonymous visitors to /login. */
export async function requireUser(redirectTo = "/login"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(redirectTo);
  return user;
}

/** Page-level role guard. Staff-only pages redirect players to their dashboard. */
export async function requireRole(roles: Role[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!roles.includes(user.role)) redirect("/dashboard?denied=1");
  return user;
}

/** Action-level guard: returns null instead of redirecting. */
export async function getAuthorizedUser(roles?: Role[]): Promise<SessionUser | null> {
  const user = await getSessionUser();
  if (!user) return null;
  if (roles && !roles.includes(user.role)) return null;
  return user;
}

export async function getClientIp(): Promise<string | null> {
  const reqHeaders = await headers();
  return (
    reqHeaders.get("cf-connecting-ip") ??
    reqHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    null
  );
}
