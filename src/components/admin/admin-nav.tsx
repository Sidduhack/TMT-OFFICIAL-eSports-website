"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export type NavItem = { href: string; label: string; badge?: number };

export function AdminNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav className="no-scrollbar flex gap-1.5 overflow-x-auto lg:flex-col lg:gap-1" aria-label="Admin navigation">
      {items.map((item) => {
        const active = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex shrink-0 items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-[12.5px] font-medium transition",
              active
                ? "bg-ember-500/12 text-white shadow-[inset_0_0_0_1px_rgba(245,34,58,0.28)]"
                : "text-steel-400 hover:bg-white/[0.04] hover:text-white"
            )}
          >
            <span>{item.label}</span>
            {item.badge && item.badge > 0 ? (
              <span className="rounded-full bg-ember-500 px-1.5 py-0.5 text-[9px] font-bold text-white">{item.badge}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
