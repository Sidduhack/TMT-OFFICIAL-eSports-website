import type { Metadata } from "next";
import { ButtonLink, SectionHeading } from "@/components/ui";
import { getPlatformStats } from "@/lib/queries";
import { getSettings, SETTING_KEYS } from "@/lib/settings";
import { formatCompactINR } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "The organisation" };

export default async function AboutPage() {
  const [stats, settings] = await Promise.all([getPlatformStats(), getSettings()]);

  return (
    <div className="pb-10">
      <section className="relative isolate overflow-hidden pb-16 pt-32">
        <div className="absolute inset-0 -z-20">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/community.jpg" alt="" className="h-full w-full object-cover opacity-35" />
          <div className="absolute inset-0 bg-gradient-to-b from-ink-950/85 via-ink-950/90 to-ink-950" />
        </div>
        <div className="container-tmt">
          <p className="eyebrow">TMT OFFICIAL</p>
          <h1 className="mt-4 max-w-3xl font-display text-4xl font-extrabold leading-[0.96] tracking-tight text-white sm:text-6xl">
            An esports org built on <span className="ember-text">trust</span>, not hype.
          </h1>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-steel-300">
            TMT OFFICIAL is a Garena Free Fire organisation based in India. We host structured tournaments
            for solo, duo and squad competitors, publish every result and pay out every prize pool we
            promise. Our community is the reason we exist.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/matches">Browse tournaments</ButtonLink>
            <ButtonLink href={settings[SETTING_KEYS.youtubeMain]} variant="secondary" target="_blank" rel="noopener noreferrer">
              Watch on YouTube
            </ButtonLink>
          </div>
        </div>
      </section>

      <section className="container-tmt">
        <div className="grid gap-3 sm:grid-cols-4">
          {[
            { label: "Players registered", value: stats.players.toLocaleString("en-IN") },
            { label: "Teams formed", value: stats.teams.toLocaleString("en-IN") },
            { label: "Tournaments hosted", value: stats.tournaments.toLocaleString("en-IN") },
            { label: "Prize pool offered", value: formatCompactINR(stats.prize_pool) },
          ].map((item) => (
            <div key={item.label} className="panel p-5">
              <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-steel-500">{item.label}</p>
              <p className="mt-2 font-display text-3xl font-semibold text-white">{item.value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-tmt mt-20">
        <SectionHeading
          eyebrow="How we operate"
          title="Competitive integrity comes first"
          description="Every TMT lobby runs on the same three rules, no exceptions."
        />
        <div className="mt-8 grid gap-4 lg:grid-cols-3">
          {[
            {
              title: "Verified entries only",
              copy: "Registration is tied to an email, a Free Fire UID and a payment verification step. Duplicate accounts are blocked at the database level.",
            },
            {
              title: "Results published, not rumoured",
              copy: "Kills, placements and points are entered by tournament managers and published as one version of truth. The leaderboard is rebuilt from published results.",
            },
            {
              title: "Private room credentials",
              copy: "Room IDs and passwords are released only to confirmed participants, one action at a time, and every release is written to an immutable audit trail.",
            },
          ].map((item) => (
            <div key={item.title} className="panel p-6">
              <h2 className="font-display text-lg font-semibold text-white">{item.title}</h2>
              <p className="mt-2 text-[13px] leading-relaxed text-steel-400">{item.copy}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container-tmt mt-20">
        <div className="grid items-center gap-8 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="overflow-hidden rounded-2xl border border-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/images/tournament-squad.jpg" alt="TMT OFFICIAL squad" className="h-full w-full object-cover" />
          </div>
          <div>
            <p className="eyebrow">The journey</p>
            <h2 className="mt-3 font-display text-3xl font-bold leading-tight text-white">
              From fan clips to a full tournament platform.
            </h2>
            <div className="mt-6 space-y-5 border-l border-white/10 pl-6">
              {[
                { year: "Origin", text: "TMT started as a roster and a fan community sharing Free Fire highlights." },
                { year: "Growth", text: "Scrims turned into open lobbies, and open lobbies turned into structured brackets." },
                { year: "Today", text: "A platform with player accounts, team management, payment verification and published standings." },
                { year: "Next", text: "Bigger prize pools, regional qualifiers and a fully transparent season ranking." },
              ].map((item) => (
                <div key={item.year} className="relative">
                  <span className="absolute -left-[31px] top-1.5 h-2.5 w-2.5 rounded-full border border-ember-500 bg-ink-950" />
                  <p className="font-display text-sm font-semibold uppercase tracking-[0.18em] text-ember-400">{item.year}</p>
                  <p className="mt-1 text-[13px] leading-relaxed text-steel-300">{item.text}</p>
                </div>
              ))}
            </div>
            <p className="mt-7 font-display text-base font-semibold italic text-steel-300">
              “My fans is my backbone.”
            </p>
          </div>
        </div>
      </section>

      <section className="container-tmt mt-20">
        <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-ember-700/20 via-ink-900 to-ink-950 p-8 sm:p-12">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div>
              <p className="eyebrow">Compete with us</p>
              <h2 className="mt-3 font-display text-2xl font-bold text-white sm:text-3xl">
                Ready to test your squad?
              </h2>
              <p className="mt-2 max-w-lg text-sm text-steel-300">
                Create an account, register for the next lobby and see where you land on the leaderboard.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <ButtonLink href="/register" size="lg">
                Create account
              </ButtonLink>
              <ButtonLink href="/contact" variant="secondary" size="lg">
                Partner with TMT
              </ButtonLink>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
