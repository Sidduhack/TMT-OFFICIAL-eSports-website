import { getEnv } from "./db";

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export type UploadKind = "avatars" | "payments" | "banners" | "tournaments" | "results" | "sponsors";

export class UploadError extends Error {}

/**
 * Validates an uploaded image by MIME type, declared size and magic bytes,
 * then stores it in R2 under a namespaced key.
 */
export async function uploadImage(
  file: FormDataEntryValue | null,
  kind: UploadKind,
  ownerId: string
): Promise<string> {
  if (!file || typeof file === "string") throw new UploadError("Please choose an image file.");
  if (file.size === 0) throw new UploadError("The selected file is empty.");
  if (file.size > MAX_IMAGE_BYTES) throw new UploadError("Images must be 4 MB or smaller.");
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new UploadError("Only JPG, PNG or WebP images are accepted.");
  }

  const env = await getEnv();
  if (!env.FILES) {
    throw new UploadError("File storage is not configured. Contact the administrator.");
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (!looksLikeImage(bytes, file.type)) {
    throw new UploadError("That file does not look like a valid image.");
  }

  const key = `${kind}/${ownerId}/${crypto.randomUUID()}.${EXTENSIONS[file.type]}`;
  await env.FILES.put(key as string, buffer, {
    httpMetadata: { contentType: file.type, cacheControl: "private, max-age=3600" },
  });
  return `/api/files/${key}`;
}

function looksLikeImage(bytes: Uint8Array, mime: string): boolean {
  if (bytes.length < 12) return false;
  if (mime === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png") {
    return (
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
    );
  }
  if (mime === "image/webp") {
    return (
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    );
  }
  return false;
}

export function keyFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const marker = "/api/files/";
  const index = url.indexOf(marker);
  if (index === -1) return null;
  return decodeURIComponent(url.slice(index + marker.length));
}

export async function deleteStoredFile(url: string | null | undefined): Promise<void> {
  const key = keyFromUrl(url);
  if (!key) return;
  const env = await getEnv();
  try {
    await env.FILES?.delete(key);
  } catch (error) {
    console.error("file_delete_failed", error);
  }
}

export async function ensureBucketWritable(): Promise<boolean> {
  const env = await getEnv();
  return Boolean(env.FILES);
}

/** Ownership + visibility check used by the /api/files route. */
export async function canReadFile(
  key: string,
  viewer: { id: string; role: string } | null
): Promise<boolean> {
  const [kind, ownerId, filename, ...extra] = key.split("/");
  if (!kind || !ownerId || !filename || extra.length > 0) return false;

  // Public media is limited to the explicit content namespaces. Unknown R2
  // keys must never become readable just because their URL was guessed.
  if (["banners", "tournaments", "sponsors", "avatars"].includes(kind)) return true;

  const { one } = await import("./db");

  if (kind === "payments") {
    if (!viewer) return false;
    if (["payment_manager", "admin", "super_admin"].includes(viewer.role)) return true;
    const owned = await one<{ id: string }>(
      "SELECT id FROM payments WHERE user_id = ? AND screenshot_url LIKE ? LIMIT 1",
      viewer.id,
      `%/api/files/${key}`
    );
    return Boolean(owned);
  }

  if (kind === "results") {
    const result = await one<{ id: string; published: number; created_by: string | null }>(
      "SELECT id, published, created_by FROM match_results WHERE screenshot_url LIKE ? LIMIT 1",
      `%/api/files/${key}`
    );
    if (!result) return false;
    if (result.published === 1) return true;
    return Boolean(
      viewer &&
      (viewer.id === result.created_by ||
        ["tournament_manager", "admin", "super_admin"].includes(viewer.role))
    );
  }

  return false;
}
