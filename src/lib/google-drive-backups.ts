import { execute, one } from "@/lib/db";
import type { AppEnv } from "@/lib/types";

const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_API = "https://www.googleapis.com/upload/drive/v3";
const BACKUP_FOLDER_NAME = "TMT OFFICIAL Backups";

function decodeKey(raw: string): Uint8Array {
  const value = raw.trim();
  if (/^[a-f0-9]{64}$/i.test(value)) {
    return new Uint8Array(value.match(/.{2}/g)!.map((part) => Number.parseInt(part, 16)));
  }
  const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  if (bytes.length !== 32) throw new Error("GOOGLE_TOKEN_ENCRYPTION_KEY must be 32 bytes (64-char hex or base64).");
  return bytes;
}

function encodeBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

export async function encryptSecret(
  value: string,
  rawKey: string
): Promise<{ ciphertext: string; iv: string }> {
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(decodeKey(rawKey)),
    "AES-GCM",
    false,
    ["encrypt"]
  );

  const iv = crypto.getRandomValues(new Uint8Array(12));

  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(new TextEncoder().encode(value))
  );

  return {
    ciphertext: encodeBase64(new Uint8Array(encrypted)),
    iv: encodeBase64(iv),
  };
}

export async function decryptSecret(
  ciphertext: string,
  iv: string,
  rawKey: string
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    toArrayBuffer(decodeKey(rawKey)),
    "AES-GCM",
    false,
    ["decrypt"]
  );

  const ivBytes = Uint8Array.from(
    atob(iv),
    (char) => char.charCodeAt(0)
  );

  const ciphertextBytes = Uint8Array.from(
    atob(ciphertext),
    (char) => char.charCodeAt(0)
  );

  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: toArrayBuffer(ivBytes) },
    key,
    toArrayBuffer(ciphertextBytes)
  );

  return new TextDecoder().decode(plain);
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    toArrayBuffer(bytes)
  );

  return Array.from(
    new Uint8Array(digest),
    (byte) => byte.toString(16).padStart(2, "0")
  ).join("");
}
export async function getDriveAccessToken(refreshToken: string, env: AppEnv): Promise<string> {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw new Error("Google OAuth client secrets are not configured.");
  }
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = (await response.json()) as { access_token?: string; error?: string };
  if (!response.ok || !data.access_token) throw new Error(`Google token refresh failed: ${data.error ?? response.status}`);
  return data.access_token;
}

async function ensureBackupFolder(accessToken: string, existingId: string | null): Promise<string> {
  if (existingId) return existingId;
  const query = encodeURIComponent(`name='${BACKUP_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
  const listResponse = await fetch(`${DRIVE_API}/files?q=${query}&pageSize=10&fields=files(id,name)`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!listResponse.ok) throw new Error(`Google Drive folder lookup failed: ${listResponse.status}`);
  const list = (await listResponse.json()) as { files?: Array<{ id: string }> };
  if (list.files?.[0]?.id) return list.files[0].id;

  const createResponse = await fetch(`${DRIVE_API}/files?fields=id,name`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ name: BACKUP_FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
  });
  const folder = (await createResponse.json()) as { id?: string };
  if (!createResponse.ok || !folder.id) throw new Error(`Google Drive folder creation failed: ${createResponse.status}`);
  return folder.id;
}

export async function uploadBackupToDrive(input: {
  env: AppEnv;
  slot: "primary" | "secondary" | "archive";
  encrypted: Uint8Array;
  filename: string;
  sha256: string;
}): Promise<{ fileId: string; size: number; accountEmail: string }> {
  const connection = await one<{
    id: string;
    account_email: string;
    refresh_token_ciphertext: string;
    refresh_token_iv: string;
    folder_id: string | null;
  }>(
    "SELECT id, account_email, refresh_token_ciphertext, refresh_token_iv, folder_id FROM google_drive_connections WHERE slot = ? AND status = 'connected'",
    input.slot
  );
  if (!connection) throw new Error(`Drive destination ${input.slot} is not connected.`);
  if (!input.env.GOOGLE_TOKEN_ENCRYPTION_KEY) throw new Error("GOOGLE_TOKEN_ENCRYPTION_KEY is not configured.");

  const refreshToken = await decryptSecret(
    connection.refresh_token_ciphertext,
    connection.refresh_token_iv,
    input.env.GOOGLE_TOKEN_ENCRYPTION_KEY
  );
  let accessToken: string;
  try {
    accessToken = await getDriveAccessToken(refreshToken, input.env);
  } catch (error) {
    if (error instanceof Error && error.message.includes("invalid_grant")) {
      await execute(
        "UPDATE google_drive_connections SET status = 'error', updated_at = ? WHERE id = ?",
        new Date().toISOString(),
        connection.id
      );
    }
    throw error;
  }
  const folderId = await ensureBackupFolder(accessToken, connection.folder_id);
  if (folderId !== connection.folder_id) {
    await execute("UPDATE google_drive_connections SET folder_id = ?, last_verified_at = ?, updated_at = ? WHERE id = ?",
      folderId, new Date().toISOString(), new Date().toISOString(), connection.id);
  }

  const start = await fetch(`${DRIVE_UPLOAD_API}/files?uploadType=resumable&fields=id,name,size,md5Checksum,appProperties`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": "application/octet-stream",
      "X-Upload-Content-Length": String(input.encrypted.byteLength),
    },
    body: JSON.stringify({
      name: input.filename,
      mimeType: "application/octet-stream",
      parents: [folderId],
      description: `TMT OFFICIAL encrypted D1 backup. SHA-256: ${input.sha256}`,
      appProperties: { tmtBackup: "true", sha256: input.sha256, slot: input.slot },
    }),
  });
  const sessionUrl = start.headers.get("Location");
  if (!start.ok || !sessionUrl) throw new Error(`Google Drive upload session failed: ${start.status}`);

  const uploaded = await fetch(sessionUrl, {
   method: "PUT",
   headers: { "Content-Type": "application/octet-stream" },
   body: toArrayBuffer(input.encrypted),
  });
  const result = (await uploaded.json()) as { id?: string; size?: string; name?: string; appProperties?: Record<string, string> };
  if (!uploaded.ok || !result.id) throw new Error(`Google Drive upload failed: ${uploaded.status}`);
  const actualSize = Number(result.size ?? 0);
  if (actualSize !== input.encrypted.byteLength || result.appProperties?.sha256 !== input.sha256) {
    throw new Error(`Drive verification failed for ${input.slot}: size mismatch.`);
  }

  await execute("UPDATE google_drive_connections SET last_verified_at = ?, status = 'connected', updated_at = ? WHERE id = ?",
    new Date().toISOString(), new Date().toISOString(), connection.id);
  return { fileId: result.id, size: actualSize, accountEmail: connection.account_email };
}
