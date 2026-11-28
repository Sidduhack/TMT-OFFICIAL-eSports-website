"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { buttonClass } from "@/components/ui";
import { Countdown } from "./countdown";
import { formatCompactINR, formatDate, formatMatchTime, modeLabel } from "@/lib/format";
import type { TournamentWithCounts } from "@/lib/queries";

const HeroCanvas = dynamic(() => import("./hero-canvas"), {
  ssr: false,
  loading: () => null,
});

export function Hero({
  featured,
  stats,
}: {
  featured: TournamentWithCounts | null;
  stats: { players: number; prize_pool: number; tournaments: number };
}) {
  const root = useRef<HTMLDivElement>(null);
  const bg = useRef<HTMLDivElement>(null);
  const [showScene, setShowScene] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px) and (prefers-reduced-motion: no-preference)");
    setShowScene(media.matches);
    const onChange = (event: MediaQueryListEvent) => setShowScene(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!root.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const context = gsap.context(() => {
      const timeline = gsap.timeline({ defaults: { ease: "power3.out", duration: 1.05 } });
      timeline
        .from("[data-hero-eyebrow]", { opacity: 0, y: 18, duration: 0.7 })
        .from("[data-hero-line]", { opacity: 0, y: 46, stagger: 0.12 }, "-=0.35")
        .from("[data-hero-copy]", { opacity: 0, y: 18 }, "-=0.55")
        .from("[data-hero-cta]", { opacity: 0, y: 16, stagger: 0.08 }, "-=0.6")
        .from("[data-hero-card]", { opacity: 0, x: 34, duration: 0.9 }, "-=0.75")
        .from("[data-hero-stat]", { opacity: 0, y: 14, stagger: 0.07 }, "-=0.6");
    }, root);

    let frame = 0;
    function onScroll() {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        if (bg.current) {
          const offset = Math.min(window.scrollY, 700);
          bg.current.style.transform = `translate3d(0, ${offset * 0.14}px, 0) scale(1.04)`;
        }
        frame = 0;
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      context.revert();
      window.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const nextDeadline = featured?.registration_deadline ?? null;

  return (
    <section
      ref={root}
      className="relative isolate min-h-[94svh] overflow-hidden pb-16 pt-28 sm:pt-32 lg:min-h-[100svh] lg:pb-20 lg:pt-36"
    >
      <div ref={bg} className="absolute inset-0 -z-20 will-change-transform">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={featured?.banner_url || "/images/hero-arena.jpg"}
          alt="TMT OFFICIAL esports arena"
          className="h-full w-full object-cover object-center opacity-60"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/85 to-ink-950/30" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950 via-transparent to-ink-950/70" />
      </div>

      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -left-40 top-1/3 h-[420px] w-[420px] rounded-full bg-ember-700/20 blur-[140px]" />
        <div className="absolute right-0 top-10 h-[360px] w-[360px] rounded-full bg-ember-500/10 blur-[130px]" />
        <div className="absolute inset-0 grid-lines opacity-40" />
      </div>

      <div className="container-tmt">
        <div className="grid items-center gap-12 lg:grid-cols-[1.02fr_0.98fr] lg:gap-8">
          <div>
            <p data-hero-eyebrow className="flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.4em] text-ember-400">
              <span className="inline-block h-px w-10 bg-ember-500/70" />
              TMT OFFICIAL · FREE FIRE ESPORTS INDIA
            </p>

            <h1 className="mt-6 font-display text-[clamp(2.6rem,7.4vw,5.4rem)] font-extrabold leading-[0.92] tracking-[-0.03em]">
              <span data-hero-line className="block metal-text">
                WHERE INDIAN
              </span>
              <span data-hero-line className="block text-white">
                FREE FIRE
              </span>
              <span data-hero-line className="block ember-text">
                LEGENDS RISE.
              </span>
            </h1>

            <p data-hero-copy className="mt-6 max-w-xl text-[15px] leading-relaxed text-steel-300 sm:text-base">
              Daily solo, duo and squad tournaments with verified brackets, transparent payments and
              real prize pools. Built for competitors — not spectators.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link data-hero-cta href={featured ? `/matches/${featured.slug}` : "/matches"} className={buttonClass("primary", "lg")}>
                Join tournament
                <span aria-hidden>→</span>
              </Link>
              <Link data-hero-cta href="/matches" className={buttonClass("secondary", "lg")}>
                Explore matches
              </Link>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4">
              <HeroStat label="Registered players" value={stats.players.toLocaleString("en-IN")} />
              <span className="hidden h-8 w-px bg-white/10 sm:block" />
              <HeroStat label="Prize pool offered" value={formatCompactINR(stats.prize_pool)} accent />
              <span className="hidden h-8 w-px bg-white/10 sm:block" />
              <HeroStat label="Tournaments run" value={String(stats.tournaments)} />
            </div>
          </div>

          <div className="relative">
            <div className="relative mx-auto aspect-square w-full max-w-[520px]">
              <div className="absolute inset-6 rounded-full bg-ember-600/20 blur-[90px]" />
              {showScene ? (
                <div className="absolute inset-0">
                  <HeroCanvas />
                </div>
              ) : (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="relative h-52 w-52 rounded-full border border-ember-500/30 bg-gradient-to-br from-ember-600/25 to-transparent">
                    <div className="absolute inset-6 rounded-full border border-white/10" />
                    <div className="absolute inset-14 rounded-full bg-ember-500/25 blur-lg" />
                  </div>
                </div>
              )}

              <div className="absolute -left-2 bottom-2 w-[86%] max-w-[330px] sm:left-0">
                <div data-hero-card className="glass-strong rounded-2xl p-4 shadow-panel">
                  {featured ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-ember-400">
                          Next drop
                        </p>
                        <p className="text-[10px] font-medium text-steel-400">{modeLabel(featured.game_mode)}</p>
                      </div>
                      <p className="mt-2 line-clamp-2 font-display text-[15px] font-semibold leading-snug text-white">
                        {featured.title}
                      </p>
                      <p className="mt-1 text-[11px] text-steel-400">
                        {formatDate(featured.match_date)} · {formatMatchTime(featured.match_time)}
                      </p>
                      <div className="mt-3 flex items-end justify-between">
                        <div>
                          <p className="text-[9px] uppercase tracking-[0.18em] text-steel-500">Prize</p>
                          <p className="font-display text-xl font-semibold text-white">
                            {formatCompactINR(featured.prize_pool)}
                          </p>
                        </div>
                        {nextDeadline ? <Countdown target={nextDeadline} compact /> : null}
                      </div>
                      <Link
                        href={`/matches/${featured.slug}`}
                        className="mt-3 flex items-center justify-between rounded-xl bg-ember-500/15 px-3 py-2 text-[11px] font-semibold text-ember-200 transition hover:bg-ember-500/25"
                      >
                        Lock your slot
                        <span aria-hidden>→</span>
                      </Link>
                    </>
                  ) : (
                    <>
                      <p className="text-[9px] font-semibold uppercase tracking-[0.22em] text-ember-400">
                        Season open
                      </p>
                      <p className="mt-2 font-display text-[15px] font-semibold text-white">
                        New tournaments drop every week.
                      </p>
                      <p className="mt-1 text-[11px] text-steel-400">
                        Create your player account and get notified the moment slots open.
                      </p>
                      <Link
                        href="/register"
                        className="mt-3 flex items-center justify-between rounded-xl bg-ember-500/15 px-3 py-2 text-[11px] font-semibold text-ember-200 transition hover:bg-ember-500/25"
                      >
                        Create free account
                        <span aria-hidden>→</span>
                      </Link>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 hidden lg:block">
        <div className="border-t border-white/[0.06] bg-ink-950/40 py-3 backdrop-blur">
          <div className="flex animate-marquee gap-10 whitespace-nowrap px-6 text-[10px] font-semibold uppercase tracking-[0.32em] text-steel-500">
            {Array.from({ length: 2 }).map((_, index) => (
              <span key={index} className="flex items-center gap-10">
                <span>Solo</span>
                <span className="text-ember-600">◆</span>
                <span>Duo</span>
                <span className="text-ember-600">◆</span>
                <span>Squad</span>
                <span className="text-ember-600">◆</span>
                <span>Verified results</span>
                <span className="text-ember-600">◆</span>
                <span>UPI prize payouts</span>
                <span className="text-ember-600">◆</span>
                <span>Free Fire India</span>
                <span className="text-ember-600">◆</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function HeroStat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div data-hero-stat>
      <p className={`font-display text-2xl font-semibold ${accent ? "text-ember-400" : "text-white"}`}>{value}</p>
      <p className="mt-0.5 text-[10px] uppercase tracking-[0.18em] text-steel-500">{label}</p>
    </div>
  );
}
