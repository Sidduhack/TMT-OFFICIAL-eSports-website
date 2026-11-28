import { getSessionUser } from "@/lib/auth";
import { getUnreadNotificationCount } from "@/lib/queries";
import { getSettings } from "@/lib/settings";
import { SiteHeader } from "@/components/site/site-header";
import { SiteFooter } from "@/components/site/site-footer";
import { MobileTabBar } from "@/components/site/mobile-tab-bar";

export const dynamic = "force-dynamic";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const [user, settings] = await Promise.all([getSessionUser(), getSettings()]);
  const unread = user ? await getUnreadNotificationCount(user.id) : 0;

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-hidden">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-ember-500 focus:px-4 focus:py-2 focus:text-sm focus:text-white"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" className="relative z-10 flex-1 pb-24 md:pb-0">
        {children}
      </main>
      <SiteFooter settings={settings} />
      <MobileTabBar user={user} unread={unread} />
    </div>
  );
}
