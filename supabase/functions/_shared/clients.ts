/**
 * One Supabase client per project. Five projects, five key pairs.
 *
 * The site never ships these keys to a browser: they are service-role keys and
 * bypass RLS. They live in the Cloudflare Worker environment (Sites -> Secrets
 * for hosted deployments, .env locally).
 */

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { requireEnv } from "./env.ts";

export type Clients = {
  identity: SupabaseClient;
  tournaments: SupabaseClient;
  payments: SupabaseClient;
  content: SupabaseClient;
  audit: SupabaseClient;
};

let cached: Clients | null = null;

function make(urlVar: string, keyVar: string): SupabaseClient {
  return createClient(requireEnv(urlVar), requireEnv(keyVar), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { "x-application-name": "tmt-edge" } },
  });
}

/** Created lazily and memoised per isolate. */
export function clients(): Clients {
  if (!cached) {
    cached = {
      identity: make("SUPA_IDENTITY_URL", "SUPA_IDENTITY_SERVICE_KEY"),
      tournaments: make("SUPA_TOURNAMENTS_URL", "SUPA_TOURNAMENTS_SERVICE_KEY"),
      payments: make("SUPA_PAYMENTS_URL", "SUPA_PAYMENTS_SERVICE_KEY"),
      content: make("SUPA_CONTENT_URL", "SUPA_CONTENT_SERVICE_KEY"),
      audit: make("SUPA_AUDIT_URL", "SUPA_AUDIT_SERVICE_KEY"),
    };
  }
  return cached;
}

/** Throws when a query failed, so callers never act on a silent empty result. */
export function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) {
    throw new Error(result.error.message);
  }
  if (result.data === null) {
    throw new Error("empty_result");
  }
  return result.data;
}
