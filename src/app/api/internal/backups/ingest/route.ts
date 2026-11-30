import { execute, getEnv, newId, one } from "@/lib/db";
import { encryptBackup, sha256Hex, uploadBackupToDrive } from "@/lib/google-drive-backups";

export const runtime = "edge";
export const dynamic = "force-dynamic";

const MAX_COMPRESSED_BYTES = 40 * 1024 * 1024;
const SLOTS = ["primary", "secondary", "archive"] as const;

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i += 1) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

export async function POST(request: Request) {
  const env = await getEnv();
  if (!env.BACKUP_INGEST_TOKEN || !env.BACKUP_ENCRYPTION_KEY) {
    return Response.json({ ok: false, error: "Backup ingestion is not configured." }, { status: 503 });
  }
  const auth = request.headers.get("authorization") ?? "";
  if (!constantTimeEqual(auth, `Bearer ${env.BACKUP_INGEST_TOKEN}`)) {
    return Response.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_COMPRESSED_BYTES) {
    return Response.json({ ok: false, error: "Compressed backup exceeds the 40 MB request limit." }, { status: 413 });
  }
  if (!request.headers.get("content-type")?.includes("application/gzip")) {
    return Response.json({ ok: false, error: "Expected an application/gzip backup." }, { status: 415 });
  }

  const compressed = new Uint8Array(await request.arrayBuffer());
  if (compressed.byteLength < 3 || compressed.byteLength > MAX_COMPRESSED_BYTES || compressed[0] !== 0x1f || compressed[1] !== 0x8b) {
    return Response.json({ ok: false, error: "Invalid or oversized gzip archive." }, { status: 400 });
  }
  const connections = await env.DB.prepare(
    "SELECT slot FROM google_drive_connections WHERE status = 'connected'"
  ).all<{ slot: string }>();
  const connected = new Set((connections.results ?? []).map((row) => row.slot));
  const missing = SLOTS.filter((slot) => !connected.has(slot));
  if (missing.length) {
    return Response.json({ ok: false, error: "Connect all three Google Drive destinations first.", missing }, { status: 409 });
  }

  const rawName = request.headers.get("x-backup-filename") ?? `tmt-official-${new Date().toISOString().replace(/[:.]/g, "-")}.sql.gz`;
  const safeName = rawName.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);
  const filename = safeName.endsWith(".tmtenc") ? safeName : `${safeName}.tmtenc`;
  const runId = newId();
  const startedAt = new Date().toISOString();
  await execute(
    "INSERT INTO backup_runs (id, filename, status, trigger_source, compressed_size, started_at) VALUES (?, ?, 'running', 'github_actions', ?, ?)",
    runId, filename, compressed.byteLength, startedAt
  );

  try {
    const encrypted = await encryptBackup(compressed, env.BACKUP_ENCRYPTION_KEY);
    const digest = await sha256Hex(encrypted);
    const results: Record<string, unknown> = {};
    let successes = 0;
    for (const slot of SLOTS) {
      try {
        const result = await uploadBackupToDrive({ env, slot, encrypted, filename, sha256: digest });
        results[slot] = { status: "verified", ...result };
        successes += 1;
      } catch (error) {
        const message = error instanceof Error ? error.message.slice(0, 300) : "Unknown upload error";
        results[slot] = { status: "failed", error: message };
      }
    }
    const status = successes === SLOTS.length ? "success" : successes > 0 ? "partial" : "failed";
    const error = status === "success" ? null : `${successes}/${SLOTS.length} destinations verified.`;
    await execute(
      "UPDATE backup_runs SET status = ?, encrypted_size = ?, sha256 = ?, destination_results = ?, error = ?, completed_at = ? WHERE id = ?",
      status, encrypted.byteLength, digest, JSON.stringify(results), error, new Date().toISOString(), runId
    );
    return Response.json({ ok: status === "success", runId, status, filename, sha256: digest, destinations: results }, {
      status: status === "success" ? 200 : 502,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message.slice(0, 500) : "Backup failed";
    await execute(
      "UPDATE backup_runs SET status = 'failed', error = ?, completed_at = ? WHERE id = ?",
      message, new Date().toISOString(), runId
    );
    return Response.json({ ok: false, runId, error: message }, { status: 500 });
  }
}
