/**
 * Request signing between the Next.js server and these edge functions.
 *
 * Supabase functions are public URLs. `verify_jwt` is turned off for the
 * internal functions because the site does not use Supabase Auth — instead
 * every call must carry an HMAC-SHA256 signature of
 *   `${timestamp}.${rawBody}`
 * keyed with TMT_INTERNAL_KEY (>= 32 bytes). This proves the caller is our
 * server, prevents tampering and, with the timestamp skew window, replay.
 *
 * The cron function uses a separate TMT_CRON_KEY header so a leaked cron key
 * cannot mint payment decisions.
 */

const encoder = new TextEncoder();
const MAX_SKEW_SECONDS = 300;

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function hmacHex(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(payload));
  return toHex(signature);
}

/** Constant-time comparison so signature checks do not leak via timing. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export type CallerIdentity = {
  /** Empty when the request was authenticated with the cron key. */
  role: "server" | "cron";
};

export async function verifyInternalRequest(
  req: Request,
  rawBody: string,
  sharedKey: string,
): Promise<CallerIdentity> {
  const timestamp = req.headers.get("x-tmt-timestamp") ?? "";
  const signature = req.headers.get("x-tmt-signature") ?? "";
  const ts = Number.parseInt(timestamp, 10);

  if (!Number.isFinite(ts)) {
    throw new HttpError(401, "missing_timestamp");
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - ts) > MAX_SKEW_SECONDS) {
    throw new HttpError(401, "stale_timestamp");
  }

  const expected = await hmacHex(sharedKey, `${timestamp}.${rawBody}`);
  if (!safeEqual(expected, signature)) {
    throw new HttpError(401, "bad_signature");
  }

  return { role: "server" };
}

export async function verifyCronRequest(req: Request, cronKey: string): Promise<void> {
  const provided = req.headers.get("x-tmt-cron-key") ?? "";
  if (!safeEqual(provided, cronKey)) {
    throw new HttpError(401, "bad_cron_key");
  }
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
