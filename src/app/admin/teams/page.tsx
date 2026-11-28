import type { Metadata } from "next";
import Link from "next/link";
import { Badge, EmptyState } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { rolesWith } from "@/lib/rbac";
import { listAllTeams } from "@/lib/admin-queries";
import { formatDate, registrationStatusMeta } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Teams admin" };

export default async function AdminTeamsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireRole(rolesWith("manage_players"));
  const { q } = await searchParams;
  const teams = await listAllTeams((q ?? "").slice(0, 60) || undefined);

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Rosters</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-white">Teams</h1>
        <p className="mt-1 text-sm text-steel-400">{teams.length} teams across all tournaments</p>
      </div>

      <form action="/admin/teams" method="get" className="panel flex gap-2 p-3">
        <input
          name="q"
          defaultValue={q ?? ""}
          placeholder="Search team, tournament or leader"
          className="input-base h-10 flex-1"
          aria-label="Search teams"
        />
        <button type="submit" className="h-10 rounded-xl bg-white/[0.07] px-5 text-sm font-medium text-white hover:bg-white/[0.12]">
          Search
        </button>
      </form>

      {teams.length === 0 ? (
        <EmptyState title="No teams yet" description="Teams created by players for duo and squad tournaments appear here." />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-white/10">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-white/[0.03] text-[10px] uppercase tracking-[0.14em] text-steel-500">
                <tr>
                  <th className="px-4 py-3">Team</th>
                  <th className="px-4 py-3">Tournament</th>
                  <th className="px-4 py-3">Leader</th>
                  <th className="px-4 py-3 text-right">Roster</th>
                  <th className="px-4 py-3">Registration</th>
                  <th className="px-4 py-3 text-right">Created</th>
                </tr>
              </thead>
              <tbody>
                {teams.map((team) => (
                  <tr key={team.id} className="border-t border-white/[0.06]">
                    <td className="px-4 py-3">
                      <p className="font-medium text-white">{team.name}</p>
                      {team.tag ? (
                        <span className="text-[10px] uppercase tracking-[0.14em] text-steel-500">{team.tag}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/matches/${team.tournament_slug}`} target="_blank" className="text-[12px] text-steel-300 hover:text-ember-300">
                        {team.tournament_title} ↗
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-steel-300">
                      {team.leader_name}
                      <p className="text-[10px] text-steel-600">{team.leader_email}</p>
                    </td>
                    <td className="px-4 py-3 text-right text-[12px] text-steel-300">{team.member_count}/6</td>
                    <td className="px-4 py-3">
                      {team.registration_status ? (
                        <Badge tone={registrationStatusMeta[team.registration_status as keyof typeof registrationStatusMeta]?.tone ?? "neutral"}>
                          {team.registration_status.replace(/_/g, " ")}
                        </Badge>
                      ) : (
                        <span className="text-[11px] text-steel-600">Not registered</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-[11px] text-steel-500">{formatDate(team.created_at)}</td>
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
