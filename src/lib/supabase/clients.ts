/**
 * Lazily-created Supabase clients, one per project.
 *
 * Memoised at module scope so a warm Worker isolate reuses the clients
 * instead of rebuilding five of them per request. Nothing here runs at import
 * time: a project with no Supabase keys configured (today's deployment) builds
 * and runs exactly as before, and only code that actually asks for a client
 * raises SupabaseConfigError.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import {
  PROJECT_KEYS,
  SupabaseConfigError,
  type ProjectConfig,
  type ProjectKey,
  missingConfig,
  normaliseUrl,
} from "./config";

export type SupabaseClients = Record<ProjectKey, SupabaseClient>;

const cache = new Map<ProjectKey, SupabaseClient>();
let configCache: Record<ProjectKey, ProjectConfig> | null = null;

/**
 * Reads Worker bindings first, then process.env. Server-only: the service keys
 * must never reach a client bundle.
 */
async function readEnv(): Promise<Record<string, string | undefined>> {
  const fromProcess: Record<string, string | undefined> = {
    SUPA_IDENTITY_URL: process.env.SUPA_IDENTITY_URL,
    SUPA_IDENTITY_SERVICE_KEY: process.env.SUPA_IDENTITY_SERVICE_KEY,
    SUPA_TOURNAMENTS_URL: process.env.SUPA_TOURNAMENTS_URL,
    SUPA_TOURNAMENTS_SERVICE_KEY: process.env.SUPA_TOURNAMENTS_SERVICE_KEY,
    SUPA_PAYMENTS_URL: process.env.SUPA_PAYMENTS_URL,
    SUPA_PAYMENTS_SERVICE_KEY: process.env.SUPA_PAYMENTS_SERVICE_KEY,
    SUPA_CONTENT_URL: process.env.SUPA_CONTENT_URL,
    SUPA_CONTENT_SERVICE_KEY: process.env.SUPA_CONTENT_SERVICE_KEY,
    SUPA_AUDIT_URL: process.env.SUPA_AUDIT_URL,
    SUPA_AUDIT_SERVICE_KEY: process.env.SUPA_AUDIT_SERVICE_KEY,
    TMT_INTERNAL_KEY: process.env.TMT_INTERNAL_KEY,
  };

  try {
    const { env } = await getCloudflareContext({ async: true });
    const bindings = env as unknown as Record<string, string | undefined>;
    for (const name of Object.keys(fromProcess)) {
      const bound = bindings[name];
      if (typeof bound === "string" && bound.length > 0) fromProcess[name] = bound;
    }
  } catch {
    // Not running inside a Worker (next dev, scripts): process.env is enough.
  }

  return fromProcess;
}

export async function getSupabaseConfig(): Promise<Record<ProjectKey, ProjectConfig>> {
  if (configCache) return configCache;

  const env = await readEnv();
  const missing = missingConfig(env);
  if (missing.length > 0) throw new SupabaseConfigError(missing);

  const entries = PROJECT_KEYS.map((key) => {
    const names =
      key === "identity"
        ? { url: "SUPA_IDENTITY_URL", key: "SUPA_IDENTITY_SERVICE_KEY" }
        : key === "tournaments"
          ? { url: "SUPA_TOURNAMENTS_URL", key: "SUPA_TOURNAMENTS_SERVICE_KEY" }
          : key === "payments"
            ? { url: "SUPA_PAYMENTS_URL", key: "SUPA_PAYMENTS_SERVICE_KEY" }
            : key === "content"
              ? { url: "SUPA_CONTENT_URL", key: "SUPA_CONTENT_SERVICE_KEY" }
              : { url: "SUPA_AUDIT_URL", key: "SUPA_AUDIT_SERVICE_KEY" };
    return [
      key,
      {
        key,
        label: key,
        url: normaliseUrl(env[names.url] as string),
        serviceKey: env[names.key] as string,
      } satisfies ProjectConfig,
    ] as const;
  });

  configCache = Object.fromEntries(entries) as Record<ProjectKey, ProjectConfig>;
  return configCache;
}

export async function getClient(key: ProjectKey): Promise<SupabaseClient> {
  const existing = cache.get(key);
  if (existing) return existing;

  const config = await getSupabaseConfig();
  const project = config[key];
  const client = createClient(project.url, project.serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      headers: { "x-application-name": "tmt-official" },
      // Storage/uploads must not be cached anywhere.
      fetch: (input, init) =>
        fetch(input, { ...init, cache: "no-store" } as RequestInit),
    },
  });

  cache.set(key, client);
  return client;
}

/** Convenience accessors; each is the same memoised client. */
export const identityDb = () => getClient("identity");
export const tournamentsDb = () => getClient("tournaments");
export const paymentsDb = () => getClient("payments");
export const contentDb = () => getClient("content");
export const auditDb = () => getClient("audit");

export async function getAllClients(): Promise<SupabaseClients> {
  const entries = await Promise.all(
    PROJECT_KEYS.map(async (key) => [key, await getClient(key)] as const),
  );
  return Object.fromEntries(entries) as SupabaseClients;
}
