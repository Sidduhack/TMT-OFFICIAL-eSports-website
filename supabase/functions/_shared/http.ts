/**
 * JSON responses, CORS and one error boundary for every function.
 *
 * The site calls these server-to-server, so CORS is not opened up: no
 * Access-Control-Allow-Origin is returned, which also means a browser cannot
 * use a stolen signature to call a function directly.
 */

import { HttpError } from "./auth.ts";

const baseHeaders = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: baseHeaders });
}

export function fail(message: string, status = 400): Response {
  return json({ ok: false, error: message }, status);
}

export type Handler = (req: Request) => Promise<Response>;

export function handle(fn: Handler): (req: Request) => Promise<Response> {
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") {
      return fail("method_not_allowed", 405);
    }
    try {
      return await fn(req);
    } catch (error) {
      if (error instanceof HttpError) {
        return fail(error.message, error.status);
      }
      const message = error instanceof Error ? error.message : "unknown_error";
      console.error("[tmt-edge] unhandled", message);
      return fail("internal_error", 500);
    }
  };
}

export async function readJson<T>(req: Request): Promise<{ raw: string; body: T }> {
  const raw = await req.text();
  if (raw.length > 64 * 1024) {
    throw new HttpError(413, "payload_too_large");
  }
  try {
    return { raw, body: JSON.parse(raw) as T };
  } catch {
    throw new HttpError(400, "invalid_json");
  }
}
