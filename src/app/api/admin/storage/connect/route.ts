import { getSessionUser, sha256Hex } from "@/lib/auth";
import { execute, getEnv, newId } from "@/lib/db";
import { can } from "@/lib/rbac";

const SLOTS = ["primary", "secondary", "archive"] as const;

function randomState(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user || !can(user.role, "manage_settings")) return new Response("Forbidden", { status: 403 });
  const url = new URL(request.url);
  const slot = url.searchParams.get("slot");
  if (!SLOTS.includes(slot as (typeof SLOTS)[number])) return new Response("Invalid destination", { status: 400 });

  const env = await getEnv();
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    return Response.redirect(new URL("/admin/storage?error=google-oauth-not-configured", url), 303);
  }
  const redirectUri = env.GOOGLE_REDIRECT_URI ?? new URL("/api/admin/storage/callback", url).toString();
  const state = randomState();
  await execute("DELETE FROM google_drive_oauth_states WHERE expires_at < ?", Math.floor(Date.now() / 1000));
  await execute(
    "INSERT INTO google_drive_oauth_states (state_hash, slot, created_by, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
    await sha256Hex(state),
    slot,
    user.id,
    Math.floor(Date.now() / 1000) + 600,
    new Date().toISOString()
  );

  const auth = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  auth.searchParams.set("client_id", env.GOOGLE_CLIENT_ID);
  auth.searchParams.set("redirect_uri", redirectUri);
  auth.searchParams.set("response_type", "code");
  auth.searchParams.set("scope", "openid email https://www.googleapis.com/auth/drive.file");
  auth.searchParams.set("access_type", "offline");
  auth.searchParams.set("prompt", "consent");
  auth.searchParams.set("include_granted_scopes", "true");
  auth.searchParams.set("state", state);
  return Response.redirect(auth, 302);
}
