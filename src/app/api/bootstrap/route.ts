import { getEnv } from "@/lib/db";
import { SCHEMA_STATEMENTS } from "@/lib/schema-statements";
import { BACKUP_SCHEMA_STATEMENTS } from "@/lib/backup-schema-statements";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" } as const;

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
 * Initialises an empty D1 database. Existing installations must apply appended
 * migration files explicitly; this endpoint never silently migrates live data.
 */
export async function POST() {
  try {
    const env = await getEnv();
    if (await isInitialised()) {
      return Response.json({ ok: true, applied: false, reason: "schema_already_exists" }, { headers: NO_STORE });
    }
    const statements = [...SCHEMA_STATEMENTS, ...BACKUP_SCHEMA_STATEMENTS];
    const CHUNK = 25;
    for (let i = 0; i < statements.length; i += CHUNK) {
      await env.DB.batch(statements.slice(i, i + CHUNK).map((sql) => env.DB.prepare(sql)));
    }
    const created = await isInitialised();
    return Response.json(
      { ok: created, applied: true, statements: statements.length },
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
