/**
 * Supabase configuration for the five TMT projects.
 *
 * These are service-role keys. They are read only on the server (Route
 * Handlers, Server Actions, server components) and never exposed through a
 * NEXT_PUBLIC_ variable. On Cloudflare they arrive as Worker bindings from
 * Sites -> Secrets; locally they come from .env.
 */

export type ProjectKey = "identity" | "tournaments" | "payments" | "content" | "audit";

export type ProjectConfig = {
  key: ProjectKey;
  label: string;
  url: string;
  serviceKey: string;
};

export class SupabaseConfigError extends Error {
  missing: string[];
  constructor(missing: string[]) {
    super(
      `Supabase is not configured. Missing: ${missing.join(", ")}. ` +
        `Add these to Sites -> Secrets (hosted) or .env (local) — see docs/supabase.md.`,
    );
    this.name = "SupabaseConfigError";
    this.missing = missing;
  }
}

const ENV_NAMES: Record<ProjectKey, { url: string; key: string; label: string }> = {
  identity: {
    url: "SUPA_IDENTITY_URL",
    key: "SUPA_IDENTITY_SERVICE_KEY",
    label: "Identity (accounts, sessions)",
  },
  tournaments: {
    url: "SUPA_TOURNAMENTS_URL",
    key: "SUPA_TOURNAMENTS_SERVICE_KEY",
    label: "Tournaments (teams, registrations, rooms)",
  },
  payments: {
    url: "SUPA_PAYMENTS_URL",
    key: "SUPA_PAYMENTS_SERVICE_KEY",
    label: "Payments (proofs, decisions)",
  },
  content: {
    url: "SUPA_CONTENT_URL",
    key: "SUPA_CONTENT_SERVICE_KEY",
    label: "Content (notifications, marketing, settings)",
  },
  audit: {
    url: "SUPA_AUDIT_URL",
    key: "SUPA_AUDIT_SERVICE_KEY",
    label: "Audit (append-only log, rate limits)",
  },
};

export const PROJECT_KEYS: ProjectKey[] = [
  "identity",
  "tournaments",
  "payments",
  "content",
  "audit",
];

export function projectEnvNames(key: ProjectKey) {
  return ENV_NAMES[key];
}

/** Normalises a project URL so we never build `https://x.supabase.co//functions`. */
export function normaliseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

/**
 * The project that hosts the edge functions. Functions can be deployed to any
 * project; identity is the default because every request already needs it.
 */
export function functionsBaseUrl(config: Record<ProjectKey, ProjectConfig>): string {
  const host = config.identity.url;
  return `${normaliseUrl(host)}/functions/v1`;
}

export function missingConfig(env: Record<string, string | undefined>): string[] {
  const missing: string[] = [];
  for (const key of PROJECT_KEYS) {
    const names = ENV_NAMES[key];
    if (!env[names.url]) missing.push(names.url);
    if (!env[names.key]) missing.push(names.key);
  }
  if (!env.TMT_INTERNAL_KEY) missing.push("TMT_INTERNAL_KEY");
  return missing;
}

/** True when all five projects are configured, without throwing. */
export function isSupabaseConfigured(env: Record<string, string | undefined>): boolean {
  return missingConfig(env).length === 0;
}
