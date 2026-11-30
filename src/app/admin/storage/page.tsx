import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { rolesWith } from "@/lib/rbac";
import { all } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Backup storage" };

type Slot = "primary" | "secondary" | "archive";
const SLOT_INFO: Array<{ slot: Slot; title: string; purpose: string }> = [
  { slot: "primary", title: "Drive A · Primary", purpose: "First independent backup copy" },
  { slot: "secondary", title: "Drive B · Secondary", purpose: "Second independent backup copy" },
  { slot: "archive", title: "Drive C · Archive", purpose: "Third independent archive copy" },
];

function summarizeDestinations(raw: string, error: string | null): string {
  try {
    const values = JSON.parse(raw) as Record<string, { status?: string }>;
    const summary = ["primary", "secondary", "archive"]
      .map((slot) => `${slot}: ${values[slot]?.status ?? "pending"}`)
      .join(" · ");
    return error ? `${summary} — ${error}` : summary;
  } catch {
    return error ?? "No destination details";
  }
}

export default async function AdminStoragePage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; error?: string }>;
}) {
  await requireRole(rolesWith("manage_settings"));
  const params = await searchParams;
  const [connections, runs] = await Promise.all([
    all<{ slot: Slot; account_email: string; status: string; last_verified_at: string | null; updated_at: string }>(
      "SELECT slot, account_email, status, last_verified_at, updated_at FROM google_drive_connections ORDER BY slot"
    ),
    all<{ id: string; filename: string; status: string; compressed_size: number; started_at: string; completed_at: string | null; destination_results: string; error: string | null }>(
      "SELECT id, filename, status, compressed_size, started_at, completed_at, destination_results, error FROM backup_runs ORDER BY started_at DESC LIMIT 10"
    ),
  ]);
  const bySlot = new Map(connections.map((connection) => [connection.slot, connection]));

  return (
    <div className="space-y-6">
      <header>
        <p className="eyebrow">Infrastructure</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-white">Backup storage</h1>
        <p className="mt-1 max-w-2xl text-sm text-steel-400">
          Connect three independent Google Drive accounts. Weekly D1 backups are encrypted before upload;
          Cloudflare R2 remains the live application file store.
        </p>
      </header>

      {params.connected ? (
        <p className="rounded-xl border border-emerald-400/20 bg-emerald-400/[0.05] p-3 text-xs text-emerald-200">
          Google Drive connected to the {params.connected} destination.
        </p>
      ) : null}
      {params.error ? (
        <p className="rounded-xl border border-rose-400/20 bg-rose-400/[0.05] p-3 text-xs text-rose-200">
          Google Drive connection failed: {params.error.replace(/-/g, " ")}. Check OAuth configuration and try again.
        </p>
      ) : null}

      <section className="grid gap-3 lg:grid-cols-3">
        {SLOT_INFO.map(({ slot, title, purpose }) => {
          const connection = bySlot.get(slot);
          return (
            <article key={slot} className="panel p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-white">{title}</h2>
                <span className={connection?.status === "connected" ? "text-[10px] font-semibold text-emerald-300" : "text-[10px] font-semibold text-amber-300"}>
                  {connection?.status === "connected" ? "CONNECTED" : "NOT CONNECTED"}
                </span>
              </div>
              <p className="mt-2 text-xs text-steel-500">{purpose}</p>
              {connection ? (
                <>
                  <p className="mt-4 break-all text-sm text-white">{connection.account_email}</p>
                  <p className="mt-1 text-[10px] text-steel-600">
                    Last verified: {connection.last_verified_at ? new Date(connection.last_verified_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "Not yet tested"}
                  </p>
                </>
              ) : (
                <p className="mt-4 text-xs text-steel-500">No Google account connected.</p>
              )}
              <a
                href={`/api/admin/storage/connect?slot=${slot}`}
                className="mt-5 inline-flex rounded-xl border border-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:border-ember-400/40 hover:bg-ember-500/10"
              >
                {connection ? "Reconnect Google Drive" : "Connect Google Drive"}
              </a>
            </article>
          );
        })}
      </section>

      <section className="panel p-5">
        <h2 className="font-display text-base font-semibold text-white">Backup policy</h2>
        <div className="mt-3 grid gap-3 text-xs text-steel-400 sm:grid-cols-2">
          <p><span className="text-steel-200">Schedule:</span> Weekly, Sunday 03:00 UTC</p>
          <p><span className="text-steel-200">Source:</span> Full Cloudflare D1 SQL export</p>
          <p><span className="text-steel-200">Format:</span> gzip + AES-256-GCM encryption</p>
          <p><span className="text-steel-200">Destinations:</span> All three connected Drives required</p>
          <p><span className="text-steel-200">Integrity:</span> SHA-256 and uploaded-size verification</p>
          <p><span className="text-steel-200">Retention:</span> No automatic deletion; manage Drive quota manually</p>
        </div>
        <p className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/[0.04] p-3 text-xs leading-relaxed text-amber-100/80">
          Backups include account identities, tournament records, payment records and audit data. They are encrypted
          before upload. Never share either encryption key or downloaded backup files.
        </p>
      </section>

      <section className="panel overflow-hidden">
        <div className="border-b border-white/[0.07] p-5">
          <h2 className="font-display text-base font-semibold text-white">Recent backup runs</h2>
          <p className="mt-1 text-xs text-steel-500">The latest 10 attempts recorded by the backup endpoint.</p>
        </div>
        {runs.length === 0 ? (
          <p className="p-5 text-sm text-steel-500">No backup runs yet. Connect all three Drives and configure the required deployment secrets.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead className="bg-white/[0.025] text-[10px] uppercase tracking-wider text-steel-500">
                <tr><th className="px-5 py-3">Started</th><th className="px-5 py-3">Archive</th><th className="px-5 py-3">Size</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Details</th></tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.id} className="border-t border-white/[0.06]">
                    <td className="whitespace-nowrap px-5 py-3 text-steel-400">{new Date(run.started_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</td>
                    <td className="px-5 py-3 text-steel-300">{run.filename}</td>
                    <td className="px-5 py-3 text-steel-400">{(run.compressed_size / 1024 / 1024).toFixed(2)} MB</td>
                    <td className="px-5 py-3"><span className={run.status === "success" ? "text-emerald-300" : run.status === "partial" ? "text-amber-300" : "text-rose-300"}>{run.status.toUpperCase()}</span></td>
                    <td className="px-5 py-3 text-steel-500">{summarizeDestinations(run.destination_results, run.error)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="panel p-5">
        <h2 className="font-display text-base font-semibold text-white">Connect requirements</h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-steel-400">
          <li>Create a Google OAuth web application and enable Google Drive API.</li>
          <li>Add this exact authorized redirect URI: <code className="break-all text-ember-200">/api/admin/storage/callback</code> on your deployed app origin.</li>
          <li>Configure GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI and GOOGLE_TOKEN_ENCRYPTION_KEY as Worker secrets.</li>
          <li>Connect each of your three Google accounts above, one slot at a time.</li>
          <li>Configure GitHub Actions secrets CLOUDFLARE_API_TOKEN, BACKUP_INGEST_URL and BACKUP_INGEST_TOKEN before enabling the weekly workflow.</li>
        </ol>
      </section>
    </div>
  );
}
