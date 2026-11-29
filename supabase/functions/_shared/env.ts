/**
 * Shared env helpers for all TMT edge functions.
 * Every function is deliberately strict: a missing key fails loudly instead of
 * silently falling back to another project.
 */

export function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function optionalEnv(name: string): string | null {
  const value = Deno.env.get(name);
  return value && value.length > 0 ? value : null;
}

/** Public base URL of the site, used for links inside emails. */
export function appUrl(): string {
  return optionalEnv("APP_URL") ?? "https://tmtofficial.in";
}
