import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/site/logo";

export function AuthShell({
  eyebrow,
  title,
  subtitle,
  children,
  footer,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="relative min-h-dvh overflow-hidden lg:grid lg:grid-cols-[1.05fr_0.95fr]">
      <div className="relative hidden lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/hero-arena.jpg" alt="" className="absolute inset-0 h-full w-full object-cover opacity-55" />
        <div className="absolute inset-0 bg-gradient-to-br from-ink-950/95 via-ink-950/70 to-ember-900/30" />
        <div className="absolute inset-0 grid-lines opacity-40" />
        <div className="relative flex h-full flex-col justify-between p-10">
          <Logo />
          <div className="max-w-md">
            <p className="font-display text-4xl font-extrabold leading-[1.02] tracking-tight text-white">
              Compete where the lobby is <span className="ember-text">verified</span>.
            </p>
            <p className="mt-4 text-sm leading-relaxed text-steel-300">
              TMT OFFICIAL runs Free Fire tournaments with published brackets, manual payment checks and
              results that actually count toward the leaderboard.
            </p>
            <p className="mt-8 font-display text-sm font-semibold italic text-ember-400">
              “My fans is my backbone.”
            </p>
          </div>
          <div className="flex items-center gap-6 text-[11px] uppercase tracking-[0.18em] text-steel-500">
            <span>Solo</span>
            <span>Duo</span>
            <span>Squad</span>
            <span className="text-ember-600">Est. India</span>
          </div>
        </div>
      </div>

      <div className="relative flex min-h-dvh flex-col justify-center px-5 py-12 sm:px-10 lg:px-14">
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-ember-900/10 via-ink-950 to-ink-950" />
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="mt-3 font-display text-3xl font-bold leading-tight text-white">{title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-steel-400">{subtitle}</p>

          <div className="mt-8">{children}</div>

          {footer ? <div className="mt-8 text-sm text-steel-400">{footer}</div> : null}

          <div className="mt-10 flex items-center justify-between text-[11px] text-steel-600">
            <Link href="/" className="hover:text-steel-300">
              ← Back to home
            </Link>
            <span>tmtofficial.in</span>
          </div>
        </div>
      </div>
    </div>
  );
}
