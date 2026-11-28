import type { Metadata } from "next";
import { Badge, EmptyState } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { rolesWith } from "@/lib/rbac";
import { listAuditLogs } from "@/lib/admin-queries";
import { formatDateTime } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Audit logs" };

export default async function AuditLogsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireRole(rolesWith("view_audit"));
  const { q } = await searchParams;
  const logs = await listAuditLogs((q ?? "").slice(0, 60) || undefined, 250);

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Security</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-white">Audit logs</h1>
        <p className="mt-1 max-w-2xl text-sm text-steel-400">
          Append-only record of privileged actions: registrations, payments, room credential access, role
          changes and content updates.
        </p>
      </div>

      <form action="/admin/audit-logs" method="get" className="panel flex gap-2 p-3">
        <input
          name="q"
          defaultValue={q ?? ""}
          placeholder="Filter by action, actor email or entity"
          className="input-base h-10 flex-1"
          aria-label="Search audit logs"
        />
        <button type="submit" className="h-10 rounded-xl bg-white/[0.07] px-5 text-sm font-medium text-white hover:bg-white/[0.12]">
          Filter
        </button>
      </form>

      {logs.length === 0 ? (
        <EmptyState title="No audit entries" description="Privileged actions will be recorded here automatically." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/10">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="bg-white/[0.03] text-[10px] uppercase tracking-[0.14em] text-steel-500">
                <tr>
                  <th className="px-4 py-3">When</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">IP</th>
                  <th className="px-4 py-3">Metadata</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id} className="border-t border-white/[0.06] align-top">
                    <td className="whitespace-nowrap px-4 py-2.5 text-[11px] text-steel-400">
                      {formatDateTime(log.created_at)}
                    </td>
                    <td className="px-4 py-2.5 text-[11px] text-steel-300">{log.actor_email ?? "system"}</td>
                    <td className="px-4 py-2.5">
                      <Badge tone={log.action.includes("fail") ? "danger" : "neutral"}>
                        {log.action.replace(/_/g, " ")}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-[11px] text-steel-400">
                      {log.entity_type ?? "—"}
                      {log.entity_id ? <p className="truncate font-mono text-[10px] text-steel-600">{log.entity_id}</p> : null}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[10px] text-steel-500">{log.ip ?? "—"}</td>
                    <td className="max-w-[280px] px-4 py-2.5 font-mono text-[10px] leading-relaxed text-steel-500">
                      <span className="line-clamp-2 break-all">{log.meta ?? "—"}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
