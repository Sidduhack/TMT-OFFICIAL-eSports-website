import type { Metadata } from "next";
import Link from "next/link";
import { Badge, EmptyState } from "@/components/ui";
import { IssueResetLink, PlayerRoleForm, PlayerStatusActions } from "@/components/admin/forms";
import { requireRole } from "@/lib/auth";
import { can, rolesWith } from "@/lib/rbac";
import { listPlayers } from "@/lib/admin-queries";
import { formatDate } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Players admin" };

export default async function AdminPlayersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; role?: string }>;
}) {
  const staff = await requireRole(rolesWith("manage_players"));
  const params = await searchParams;
  const players = await listPlayers({
    search: (params.q ?? "").slice(0, 60) || undefined,
    status: params.status,
    role: params.role,
  });

  const canManageRoles = can(staff.role, "manage_roles");

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">People</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-white">Players</h1>
        <p className="mt-1 text-sm text-steel-400">{players.length} accounts matched</p>
      </div>

      <form action="/admin/players" method="get" className="panel flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
        <input
          name="q"
          defaultValue={params.q ?? ""}
          placeholder="Search name, email, Free Fire name or UID"
          className="input-base h-10 flex-1"
          aria-label="Search players"
        />
        <select name="status" defaultValue={params.status ?? "all"} className="input-base h-10 sm:w-40">
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </select>
        <select name="role" defaultValue={params.role ?? "all"} className="input-base h-10 sm:w-44">
          <option value="all">All roles</option>
          <option value="player">Player</option>
          <option value="tournament_manager">Tournament manager</option>
          <option value="payment_manager">Payment manager</option>
          <option value="admin">Admin</option>
          <option value="super_admin">Super admin</option>
        </select>
        <button type="submit" className="h-10 rounded-xl bg-white/[0.07] px-5 text-sm font-medium text-white hover:bg-white/[0.12]">
          Search
        </button>
      </form>

      {players.length === 0 ? (
        <EmptyState title="No players found" description="Try a different search or clear the filters." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/10">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left text-sm">
              <thead className="bg-white/[0.03] text-[10px] uppercase tracking-[0.14em] text-steel-500">
                <tr>
                  <th className="px-4 py-3">Player</th>
                  <th className="px-4 py-3">Free Fire</th>
                  <th className="px-4 py-3">Activity</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Manage</th>
                </tr>
              </thead>
              <tbody>
                {players.map((player) => (
                  <tr key={player.id} className="border-t border-white/[0.06] align-top">
                    <td className="px-4 py-3">
                      <p className="font-medium text-white">{player.full_name}</p>
                      <p className="text-[11px] text-steel-500">{player.email}</p>
                      <p className="text-[10px] text-steel-600">Joined {formatDate(player.created_at)}</p>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-steel-300">
                      {player.free_fire_name ?? "—"}
                      <p className="font-mono text-[10px] text-steel-500">{player.free_fire_uid ?? "no uid"}</p>
                    </td>
                    <td className="px-4 py-3 text-[11px] text-steel-400">
                      {player.registrations} registrations
                      <p>{player.teams} teams</p>
                      <p className="text-steel-600">
                        {player.last_login_at ? `Last login ${formatDate(player.last_login_at)}` : "Never logged in"}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={player.role === "player" ? "neutral" : "info"}>
                        {player.role.replace(/_/g, " ")}
                      </Badge>
                      {canManageRoles && player.id !== staff.id ? (
                        <div className="mt-2 w-40">
                          <PlayerRoleForm playerId={player.id} role={player.role} />
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={player.status === "active" ? "success" : "danger"}>{player.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-end gap-1">
                        {player.id === staff.id ? (
                          <span className="text-[10px] text-steel-600">This is you</span>
                        ) : (
                          <PlayerStatusActions playerId={player.id} status={player.status} />
                        )}
                        <IssueResetLink playerId={player.id} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-steel-600">
        Suspending an account revokes every active session. Role changes are restricted to super admins and
        written to the audit log.{" "}
        <Link href="/admin/audit-logs" className="text-steel-400 hover:text-white">
          View audit log →
        </Link>
      </p>
    </div>
  );
}
