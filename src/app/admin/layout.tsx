import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminNav } from "@/components/admin/admin-nav";
import { Logo } from "@/components/site/logo";
import { getSessionUser } from "@/lib/auth";
import { can, canAccessAdmin, roleLabel } from "@/lib/rbac";
import { getPendingPaymentCount } from "@/lib/admin-queries";
import { initials } from "@/lib/format";

export const dynamic = "force-dynamic";

const PUBLIC_SITE_URL = "https://tmtofficial.in";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/admin");
  if (!canAccessAdmin(user.role)) redirect("/dashboard?denied=1");

  const pendingPayments = can(user.role, "manage_payments") ? await getPendingPaymentCount() : 0;

  const items = [
    { href: "/admin", label: "Overview" },
    { href: "/admin/matches", label: "Tournaments", show: can(user.role, "manage_tournaments") },
    { href: "/admin/players", label: "Players", show: can(user.role, "manage_players") },
    { href: "/admin/teams", label: "Teams", show: can(user.role, "manage_players") },
    { href: "/admin/payments", label: "Payments", show: can(user.role, "manage_payments"), badge: pendingPayments },
    { href: "/admin/results", label: "Results", show: can(user.role, "manage_results") },
    { href: "/admin/banners", label: "Content", show: can(user.role, "manage_content") },
    { href: "/admin/settings", label: "Settings", show: can(user.role, "manage_settings") },
    { href: "/admin/audit-logs", label: "Audit logs", show: can(user.role, "view_audit") },
  ]
    .filter((item) => item.show !== false)
    .map(({ href, label, badge }) => ({ href, label, badge }));

  return (
    <div className="min-h-dvh bg-ink-950">
      <div className="mx-auto flex max-w-[1500px] flex-col lg:flex-row">
        <aside className="border-b border-white/[0.07] bg-ink-900/60 px-4 py-4 lg:sticky lg:top-0 lg:h-dvh lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r lg:px-5 lg:py-6">
          <div className="flex items-center justify-between gap-3">
            <Logo />
            <a
              href={PUBLIC_SITE_URL}
              className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-steel-400 transition hover:text-white lg:hidden"
            >
              Site
            </a>
          </div>

          <div className="mt-6 hidden rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 lg:block">
            <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-steel-500">Signed in</p>
            <div className="mt-2 flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-ember-500/15 text-[11px] font-bold text-ember-200">
                {user.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  initials(user.fullName)
                )}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[12px] font-medium text-white">{user.fullName}</p>
                <p className="truncate text-[10px] text-steel-500">{roleLabel(user.role)}</p>
              </div>
            </div>
          </div>

          <div className="mt-4">
            <AdminNav items={items} />
          </div>

          <div className="mt-5 hidden border-t border-white/[0.07] pt-4 lg:block">
            <a href={PUBLIC_SITE_URL} className="block px-3 py-2 text-[12px] text-steel-400 transition hover:text-white">
              ← Back to site
            </a>
            <form action="/api/auth/logout" method="post">
              <button className="w-full rounded-lg px-3 py-2 text-left text-[12px] text-steel-400 transition hover:bg-white/[0.04] hover:text-white">
                Sign out
              </button>
            </form>
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-4 pb-16 pt-5 sm:px-6 lg:px-8 lg:pt-8">{children}</main>
      </div>
    </div>
  );
}
