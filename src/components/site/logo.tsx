import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <Link href="/" className={cn("group flex items-center gap-3", className)} aria-label="TMT OFFICIAL home">
      <span className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center">
        <svg viewBox="0 0 40 40" className="h-9 w-9 drop-shadow-[0_0_12px_rgba(245,34,58,0.45)]">
          <defs>
            <linearGradient id="tmt-logo" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ff5566" />
              <stop offset="0.55" stopColor="#f5223a" />
              <stop offset="1" stopColor="#8c0817" />
            </linearGradient>
          </defs>
          <path d="M20 1.5 38.5 12v16L20 38.5 1.5 28V12z" fill="url(#tmt-logo)" />
          <path d="M20 5 35 13.5v13L20 35 5 26.5v-13z" fill="#08080a" />
          <path d="M7.6 13.2h7.2l5.2 8.6 5.2-8.6h7.2l-8.7 14.1h-7.4z" fill="#fff" />
        </svg>
      </span>
      {!compact ? (
        <span className="flex flex-col leading-none">
          <span className="font-display text-[17px] font-extrabold tracking-[0.16em] text-white">TMT</span>
          <span className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.42em] text-ember-400">Official</span>
        </span>
      ) : null}
    </Link>
  );
}
