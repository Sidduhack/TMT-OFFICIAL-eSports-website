import { getSessionUser, sha256Hex } from "@/lib/auth";
import { execute, getEnv, one, newId } from "@/lib/db";
import { can } from "@/lib/rbac";
import { encryptSecret } from "@/lib/google-drive-backups";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code") ?? "";
  const error = url.searchParams.get("error");
  const user = await getSessionUser();

  if (!user || !can(user.role, "manage_settings")) {
    return Response.redirect(new URL("/login?next=/admin/storage", url), 303);
  }
  if (!state || state.length > 128) {
    return Response.redirect(new URL("/admin/storage?error=invalid-state", url), 303);
  }

  const stateHash = await sha256Hex(state);
  const record = await one<{ slot: string; created_by: string; expires_at: number }>(
    "SELECT slot, created_by, expires_at FROM google_drive_oauth_states WHERE state_hash = ?",
    stateHash
  );
  await execute("DELETE FROM google_drive_oauth_states WHERE state_hash = ?", stateHash);

  if (!record || record.created_by !== user.id || record.expires_at < Math.floor(Date.now() / 1000)) {
    return Response.redirect(new URL("/admin/storage?error=expired-state", url), 303);
  }
  if (error || !code) {
    return Response.redirect(new URL("/admin/storage?error=google-consent-denied", url), 303);
  }

  const env = await getEnv();
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_TOKEN_ENCRYPTION_KEY) {
    return Response.redirect(new URL("/admin/storage?error=missing-secrets", url), 303);
  }
  const redirectUri = env.GOOGLE_REDIRECT_URI ?? new URL("/api/admin/storage/callback", url).toString();
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const tokens = (await tokenResponse.json()) as { access_token?: string; refresh_token?: string };
  if (!tokenResponse.ok || !tokens.access_token || !tokens.refresh_token) {
    return Response.redirect(new URL("/admin/storage?error=refresh-token-not-returned", url), 303);
  }

  const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  const profile = (await profileResponse.json()) as { email?: string };
  if (!profileResponse.ok || !profile.email) {
    return Response.redirect(new URL("/admin/storage?error=google-profile-failed", url), 303);
  }

  const driveCheck = await fetch("https://www.googleapis.com/drive/v3/files?pageSize=1&fields=files(id)", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });
  if (!driveCheck.ok) {
    return Response.redirect(new URL("/admin/storage?error=drive-api-access-failed", url), 303);
  }

  const email = profile.email.toLowerCase();
  const duplicate = await one<{ slot: string }>(
    "SELECT slot FROM google_drive_connections WHERE account_email = ? AND slot <> ? LIMIT 1",
    email,
    record.slot
  );
  if (duplicate) {
    return Response.redirect(new URL("/admin/storage?error=drive-account-already-used", url), 303);
  }

  const encrypted = await encryptSecret(tokens.refresh_token, env.GOOGLE_TOKEN_ENCRYPTION_KEY);
  const now = new Date().toISOString();
  await execute(
    `INSERT INTO google_drive_connections
      (id, slot, account_email, refresh_token_ciphertext, refresh_token_iv, folder_id, status, last_verified_at, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, NULL, 'connected', ?, ?, ?, ?)
     ON CONFLICT(slot) DO UPDATE SET
       account_email = excluded.account_email,
       refresh_token_ciphertext = excluded.refresh_token_ciphertext,
       refresh_token_iv = excluded.refresh_token_iv,
       folder_id = NULL,
       status = 'connected',
       last_verified_at = excluded.last_verified_at,
       created_by = excluded.created_by,
       updated_at = excluded.updated_at`,
    newId(), record.slot, email, encrypted.ciphertext, encrypted.iv, now, user.id, now, now
  );

  return Response.redirect(
    new URL(`/admin/storage?connected=${encodeURIComponent(record.slot)}`, url),
    303
  );
}
