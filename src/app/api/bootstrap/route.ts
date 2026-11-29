import { getEnv } from "@/lib/db";
import { SCHEMA_STATEMENTS } from "@/lib/schema-statements";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

/** True once the schema exists — checked against the users table every other page needs. */
async function isInitialised(): Promise<boolean> {
  const env = await getEnv();
  const row = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'users'"
  ).first<{ name: string }>();
  return Boolean(row);
}

export async function GET() {
  return Response.json({ initialised: await isInitialised() }, { headers: NO_STORE });
}

/**
 * Applies src/db/migrations/0001_init.sql to an empty database.
 *
 * Platform-provisioned D1 databases have no shell access, so the first deploy
 * initialises itself here. Every statement uses CREATE ... IF NOT EXISTS, so a
 * retry after a partial failure is safe, and the endpoint becomes a no-op as
 * soon as the schema is present. It never inserts data or credentials.
 */
export async function POST() {
  try {
    const env = await getEnv();
    if (await isInitialised()) {
      return Response.json({ ok: true, applied: false }, { headers: NO_STORE });
    }

    // D1 accepts a limited number of statements per batch; chunk to stay well under it.
    const CHUNK = 25;
    for (let i = 0; i < SCHEMA_STATEMENTS.length; i += CHUNK) {
      const chunk = SCHEMA_STATEMENTS.slice(i, i + CHUNK);
      await env.DB.batch(chunk.map((sql) => env.DB.prepare(sql)));
    }

    const created = await isInitialised();
    return Response.json(
      { ok: created, applied: true, statements: SCHEMA_STATEMENTS.length },
      { status: created ? 200 : 500, headers: NO_STORE }
    );
  } catch (error) {
    console.error("bootstrap_failed", error);
    return Response.json(
      { ok: false, error: error instanceof Error ? error.message : "unknown_error" },
      { status: 500, headers: NO_STORE }
    );
  }
}
