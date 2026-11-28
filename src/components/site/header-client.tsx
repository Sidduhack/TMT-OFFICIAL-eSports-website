"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { buttonClass } from "@/components/ui";
import { Logo } from "./logo";
import type { SessionUser } from "@/lib/types";

const LINKS = [
  { href: "/matches", label: "Tournaments" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/about", label: "Organisation" },
  { href: "/contact", label: "Contact" },
];

export function HeaderClient({ user, unread }: { user: SessionUser | null; unread: number }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 24);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const isStaff = user && ["admin", "super_admin", "tournament_manager", "payment_manager"].includes(user.role);

  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 transition-all duration-500",
        scrolled ? "py-2.5" : "py-4"
      )}
    >
      <div className="container-tmt">
        <div
          className={cn(
            "flex items-center justify-between gap-4 rounded-2xl px-4 transition-all duration-500 sm:px-5",
            scrolled
              ? "glass-strong h-14 shadow-[0_18px_50px_-30px_rgba(0,0,0,0.9)]"
              : "h-16 border border-transparent bg-transparent"
          )}
        >
          <Logo />

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main navigation">
            {LINKS.map((link) => {
              const active = pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    "relative rounded-full px-4 py-2 text-[13px] font-medium transition",
                    active ? "text-white" : "text-steel-400 hover:text-white"
                  )}
                >
                  {link.label}
                  {active ? (
                    <span className="absolute inset-x-4 -bottom-0.5 h-px bg-gradient-to-r from-transparent via-ember-500 to-transparent" />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            {user ? (
              <>
                <Link
                  href="/notifications"
                  className="relative hidden h-9 w-9 items-center justify-center rounded-full border border-white/10 text-steel-300 transition hover:border-white/25 hover:text-white sm:inline-flex"
                  aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
                >
                  <BellIcon />
                  {unread > 0 ? (
                    <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-ember-500 px-1 text-[9px] font-bold text-white">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  ) : null}
                </Link>
                {isStaff ? (
                  <Link
                    href="/admin"
                    className="hidden rounded-full border border-ember-500/40 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-ember-300 transition hover:bg-ember-500/15 md:inline-flex"
                  >
                    Admin
                  </Link>
                ) : null}
                <Link
                  href="/dashboard"
                  className="hidden items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] py-1.5 pl-1.5 pr-3.5 text-[13px] font-medium text-white transition hover:border-white/25 sm:inline-flex"
                >
                  <span className="flex h-7 w-7 items-center justify-center overflow-hidden rounded-full bg-ember-500/20 text-[11px] font-bold text-ember-200">
                    {user.avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      user.fullName.slice(0, 1).toUpperCase()
                    )}
                  </span>
                  <span className="max-w-24 truncate">{user.fullName.split(" ")[0]}</span>
                </Link>
                <Link href="/login" className={cn(buttonClass("primary", "sm"), "hidden lg:inline-flex")}>
                  Enter Arena
                </Link>
              </>
            ) : (
              <>
                <Link href="/login" className="hidden text-[13px] font-medium text-steel-300 transition hover:text-white sm:block">
                  Sign in
                </Link>
                <Link href="/register" className={cn(buttonClass("primary", "sm"), "hidden sm:inline-flex")}>
                  Join the arena
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/12 text-white transition hover:border-white/30 lg:hidden"
              aria-label={open ? "Close menu" : "Open menu"}
              aria-expanded={open}
            >
              {open ? (
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M4 7h16M4 12h16M4 17h10" strokeLinecap="round" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {open ? (
        <div className="fixed inset-0 top-[68px] z-40 overflow-y-auto bg-ink-950/97 px-5 pb-28 pt-6 backdrop-blur-xl lg:hidden">
          <nav className="flex flex-col" aria-label="Mobile navigation">
            {LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="hairline flex items-center justify-between py-4 font-display text-xl font-semibold text-white"
              >
                {link.label}
                <span className="text-ember-500">→</span>
              </Link>
            ))}
            {user ? (
              <>
                {[
                  { href: "/dashboard", label: "Dashboard" },
                  { href: "/my-matches", label: "My matches" },
                  { href: "/team", label: "My team" },
                  { href: "/profile", label: "Profile" },
                  ...(isStaff ? [{ href: "/admin", label: "Admin console" }] : []),
                ].map((link) => (
                  <Link key={link.href} href={link.href} className="hairline flex items-center justify-between py-3.5 text-[15px] text-steel-300">
                    {link.label}
                    <span className="text-steel-500">→</span>
                  </Link>
                ))}
                <form action="/api/auth/logout" method="post" className="mt-6">
                  <button className={cn(buttonClass("secondary", "md"), "w-full")}>Sign out</button>
                </form>
              </>
            ) : (
              <div className="mt-6 grid gap-3">
                <Link href="/register" className={cn(buttonClass("primary", "md"), "w-full")}>
                  Create player account
                </Link>
                <Link href="/login" className={cn(buttonClass("secondary", "md"), "w-full")}>
                  Sign in
                </Link>
              </div>
            )}
          </nav>
        </div>
      ) : null}
    </header>
  );
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M18 8a6 6 0 10-12 0c0 7-3 8-3 8h18s-3-1-3-8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M13.7 21a2 2 0 01-3.4 0" strokeLinecap="round" />
    </svg>
  );
}
