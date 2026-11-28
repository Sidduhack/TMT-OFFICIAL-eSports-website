import Link from "next/link";
import { Logo } from "./logo";
import { SETTING_KEYS } from "@/lib/settings";

export function SiteFooter({ settings }: { settings: Record<string, string> }) {
  const year = new Date().getFullYear();
  const socials = [
    { label: "YouTube", href: settings[SETTING_KEYS.youtubeMain] },
    { label: "YouTube 2", href: settings[SETTING_KEYS.youtubeAlt] },
    { label: "Instagram", href: settings[SETTING_KEYS.instagramUrl] },
    { label: "Discord", href: settings[SETTING_KEYS.discordUrl] },
  ].filter((item) => Boolean(item.href));

  return (
    <footer className="relative z-10 mt-20 border-t border-white/[0.07] bg-ink-950/80">
      <div className="container-tmt py-14">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-steel-400">
              TMT OFFICIAL is a Free Fire esports organisation built for Indian competitors. Verified
              brackets, transparent payments and real prize pools.
            </p>
            <p className="mt-4 font-display text-sm font-semibold italic text-ember-400">
              “My fans is my backbone.”
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {socials.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-full border border-white/12 px-3 py-1.5 text-[11px] font-medium text-steel-300 transition hover:border-ember-500/50 hover:text-white"
                >
                  {social.label}
                </a>
              ))}
            </div>
          </div>

          <FooterColumn
            title="Compete"
            links={[
              { href: "/matches", label: "All tournaments" },
              { href: "/matches?format=solo", label: "Solo events" },
              { href: "/matches?format=duo", label: "Duo events" },
              { href: "/matches?format=squad", label: "Squad events" },
              { href: "/leaderboard", label: "Leaderboard" },
            ]}
          />
          <FooterColumn
            title="Players"
            links={[
              { href: "/register", label: "Create account" },
              { href: "/login", label: "Sign in" },
              { href: "/dashboard", label: "Dashboard" },
              { href: "/my-matches", label: "My matches" },
              { href: "/team", label: "Team hub" },
            ]}
          />
          <FooterColumn
            title="Organisation"
            links={[
              { href: "/about", label: "About TMT" },
              { href: "/contact", label: "Contact & support" },
              { href: settings[SETTING_KEYS.youtubeMain] ?? "https://www.youtube.com/@tmt_official-y2x", label: "YouTube channel" },
              { href: "/register", label: "Join the community" },
            ]}
          />
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/[0.07] pt-6 text-[12px] text-steel-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} TMT OFFICIAL. All rights reserved. Not affiliated with Garena.</p>
          <div className="flex flex-wrap items-center gap-4">
            <span>Free Fire is a trademark of Garena</span>
            <span className="hidden sm:inline">·</span>
            <span>{settings[SETTING_KEYS.supportEmail]}</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

function FooterColumn({ title, links }: { title: string; links: Array<{ href: string; label: string }> }) {
  return (
    <div>
      <p className="eyebrow mb-4">{title}</p>
      <ul className="space-y-2.5">
        {links.map((link) => {
          const external = link.href.startsWith("http");
          return (
            <li key={`${title}-${link.label}`}>
              {external ? (
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-steel-400 transition hover:text-white"
                >
                  {link.label}
                </a>
              ) : (
                <Link href={link.href} className="text-sm text-steel-400 transition hover:text-white">
                  {link.label}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
