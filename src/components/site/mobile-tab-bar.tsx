"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import type { SessionUser } from "@/lib/types";

export function MobileTabBar({ user, unread }: { user: SessionUser | null; unread: number }) {
  const pathname = usePathname();
  const items = [
    { href: "/", label: "Home", icon: HomeIcon },
    { href: "/matches", label: "Matches", icon: TrophyIcon },
    { href: "/leaderboard", label: "Ranks", icon: ChartIcon },
    user ? { href: "/dashboard", label: "Me", icon: UserIcon } : { href: "/login", label: "Sign in", icon: UserIcon },
  ];

  let hidden = false;
  if (pathname.startsWith("/login") || pathname.startsWith("/register") || pathname.startsWith("/setup")) hidden = true;
  if (pathname.startsWith("/room/")) hidden = false;

  if (hidden) return null;

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-ink-950/92 px-2 pb-[max(env(safe-area-inset-bottom),0.4rem)] pt-1.5 backdrop-blur-xl md:hidden"
      aria-label="Mobile navigation"
    >
      <div className="mx-auto flex max-w-md items-stretch justify-between">
        {items.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "relative flex flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] font-medium transition",
                active ? "text-white" : "text-steel-500"
              )}
            >
              <span className="relative">
                <Icon active={active} />
                {item.href === "/dashboard" && unread > 0 ? (
                  <span className="absolute -right-1.5 -top-1 h-1.5 w-1.5 rounded-full bg-ember-500" />
                ) : null}
              </span>
              {item.label}
              {active ? <span className="absolute -top-1.5 h-0.5 w-6 rounded-full bg-ember-500" /> : null}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

type IconProps = { active?: boolean };

function HomeIcon({ active }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={active ? 2 : 1.6}>
      <path d="M3 10.5 12 3l9 7.5V21H3z" strokeLinejoin="round" />
    </svg>
  );
}

function TrophyIcon({ active }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={active ? 2 : 1.6}>
      <path d="M8 4h8v5a4 4 0 11-8 0V4z" strokeLinejoin="round" />
      <path d="M8 5H5v2a3 3 0 003 3M16 5h3v2a3 3 0 01-3 3M10 17h4M12 13v4M8 21h8" strokeLinecap="round" />
    </svg>
  );
}

function ChartIcon({ active }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={active ? 2 : 1.6}>
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" strokeLinecap="round" />
    </svg>
  );
}

function UserIcon({ active }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={active ? 2 : 1.6}>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M4.5 20a7.5 7.5 0 0115 0" strokeLinecap="round" />
    </svg>
  );
}
