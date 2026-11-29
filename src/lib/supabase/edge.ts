/**
 * Server-to-server calls to the Supabase edge functions.
 *
 * Every call is signed with HMAC-SHA256 over `${timestamp}.${body}` using
 * TMT_INTERNAL_KEY, matching supabase/functions/_shared/auth.ts. The signing
 * key never leaves the Worker, and a function URL is useless without it.
 */

import { getSupabaseConfig } from "./clients";
import { functionsBaseUrl } from "./config";

export type EdgeFunctionName =
  | "payment-verify"
  | "room-credentials"
  | "notify"
  | "upload-url"
  | "cron-sweep";

export type EdgeResult<T> = { ok: true; data: T } | { ok: false; error: string; status: number };

const encoder = new TextEncoder();

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacHex(secret: string, payload: string): Promise<string> {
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

/** The shared signing secret, read from the Worker binding or process.env. */
async function internalKey(): Promise<string> {
  let key = process.env.TMT_INTERNAL_KEY;

  try {
    const { getCloudflareContext } = await import("@opennextjs/cloudflare");
    const { env } = await getCloudflareContext({ async: true });
    const bound = (env as unknown as Record<string, string | undefined>).TMT_INTERNAL_KEY;
    if (typeof bound === "string" && bound.length > 0) key = bound;
  } catch {
    // Outside a Worker; process.env is authoritative.
  }

  if (!key) {
    throw new Error("TMT_INTERNAL_KEY is not set — edge functions cannot be called.");
  }
  return key;
}

/**
 * Invokes an edge function. Never throws for an HTTP/JSON failure: callers get
 * a discriminated result so a payment page can render an honest error instead
 * of crashing a server action.
 */
export async function callEdge<T>(
  name: EdgeFunctionName,
  payload: Record<string, unknown>,
): Promise<EdgeResult<T>> {
  const config = await getSupabaseConfig();
  const body = JSON.stringify(payload);
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = await hmacHex(await internalKey(), `${timestamp}.${body}`);

  let response: Response;
  try {
    response = await fetch(`${functionsBaseUrl(config)}/${name}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-tmt-timestamp": timestamp,
        "x-tmt-signature": signature,
      },
      body,
      cache: "no-store",
    });
  } catch (error) {
    return {
      ok: false,
      status: 0,
      error: error instanceof Error ? error.message : "network_error",
    };
  }

  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const message =
      parsed && typeof parsed === "object" && "error" in parsed
        ? String((parsed as { error: unknown }).error)
        : `http_${response.status}`;
    return { ok: false, status: response.status, error: message };
  }

  return { ok: true, data: (parsed ?? {}) as T };
}

/* ---------------------------------------------------------------- payloads */

export type PaymentDecisionResult = {
  ok: boolean;
  status?: string;
  slotNo?: number | null;
  alreadyProcessed?: boolean;
  error?: string;
};

export function decidePayment(input: {
  paymentId: string;
  decision: "approved" | "rejected";
  actorId: string;
  actorEmail?: string;
  actorRole?: string;
  note?: string;
  tranId?: string;
  ip?: string;
}) {
  return callEdge<PaymentDecisionResult>("payment-verify", input);
}

export function revealRoom(input: {
  tournamentId: string;
  userId: string;
  actorRole?: string;
  ip?: string;
  userAgent?: string;
}) {
  return callEdge<{
    room: {
      code: string | null;
      password: string | null;
      instructions: string | null;
      publishedAt: string | null;
      updatedAt: string;
    };
  }>("room-credentials", input);
}

export function requestProofUpload(input: {
  userId: string;
  registrationId: string;
  contentType: "image/png" | "image/jpeg" | "image/webp";
  actorRole?: string;
}) {
  return callEdge<{ path: string; token: string; signedUrl: string }>("upload-url", input);
}

export function sendNotification(input: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  userId?: string;
  notification?: {
    title: string;
    body: string;
    type?: "info" | "success" | "warning" | "error";
    link?: string;
  };
  actorId?: string;
}) {
  return callEdge<{ sent: boolean; notificationId: string | null }>("notify", input);
}
