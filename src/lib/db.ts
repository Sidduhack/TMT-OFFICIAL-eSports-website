import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { AppEnv } from "./types";

/** Cloudflare bindings injected by OpenNext / Wrangler. */
export async function getEnv(): Promise<AppEnv> {
  const { env } = await getCloudflareContext({ async: true });
  return env as unknown as AppEnv;
}

export async function getDB(): Promise<D1Database> {
  const env = await getEnv();
  if (!env.DB) {
    throw new Error("D1 binding `DB` is not available. Run `npm run db:local` for local dev.");
  }
  return env.DB;
}

function normalise(value: unknown): string | number | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

export async function all<T>(sql: string, ...params: unknown[]): Promise<T[]> {
  const db = await getDB();
  const result = await db
    .prepare(sql)
    .bind(...params.map(normalise))
    .all<T>();
  return result.results ?? [];
}

export async function one<T>(sql: string, ...params: unknown[]): Promise<T | null> {
  const db = await getDB();
  return db
    .prepare(sql)
    .bind(...params.map(normalise))
    .first<T>();
}

export async function execute(
  sql: string,
  ...params: unknown[]
): Promise<{ changes: number; lastRowId: number | null }> {
  const db = await getDB();
  const res = await db
    .prepare(sql)
    .bind(...params.map(normalise))
    .run();
  const meta = res.meta as { changes?: number; last_row_id?: number };
  return { changes: meta.changes ?? 0, lastRowId: meta.last_row_id ?? null };
}

/**
 * Executes statements atomically. D1 runs a batch inside a single transaction,
 * which is how registration / payment state transitions stay consistent.
 */
export async function batch(
  statements: Array<{ sql: string; params?: unknown[] }>
): Promise<void> {
  if (statements.length === 0) return;
  const db = await getDB();
  const prepared = statements.map((s) =>
    db.prepare(s.sql).bind(...(s.params ?? []).map(normalise))
  );
  await db.batch(prepared);
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function newId(): string {
  return crypto.randomUUID();
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 72);
}
