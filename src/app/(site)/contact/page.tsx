import type { Metadata } from "next";
import { ContactForm } from "@/components/site/contact-form";
import { SectionHeading } from "@/components/ui";
import { getSettings, SETTING_KEYS } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contact & support" };

export default async function ContactPage() {
  const settings = await getSettings();

  const channels = [
    { label: "Support email", value: settings[SETTING_KEYS.supportEmail], href: `mailto:${settings[SETTING_KEYS.supportEmail]}` },
    { label: "Community Discord", value: "discord.gg/tmtofficial", href: settings[SETTING_KEYS.discordUrl] },
    { label: "Instagram", value: "@tmt_official", href: settings[SETTING_KEYS.instagramUrl] },
    { label: "YouTube", value: "@tmt_official-y2x", href: settings[SETTING_KEYS.youtubeMain] },
  ].filter((item) => Boolean(item.href));

  return (
    <div className="container-tmt pt-28 sm:pt-32">
      <SectionHeading
        eyebrow="Support"
        title={
          <>
            Talk to the <span className="ember-text">TMT team</span>
          </>
        }
        description="Payment issues, team disputes, tournament queries or partnership requests — send it here and an organiser will respond."
      />

      <div className="mt-10 grid gap-6 lg:grid-cols-[1.25fr_0.75fr] lg:items-start">
        <div className="panel p-6 sm:p-8">
          <ContactForm />
        </div>

        <div className="space-y-4">
          <div className="panel p-6">
            <p className="eyebrow">Direct channels</p>
            <ul className="mt-4 space-y-3">
              {channels.map((channel) => (
                <li key={channel.label}>
                  <a
                    href={channel.href}
                    target={channel.href.startsWith("http") ? "_blank" : undefined}
                    rel="noopener noreferrer"
                    className="group flex items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 transition hover:border-ember-500/35"
                  >
                    <div>
                      <p className="text-[9px] uppercase tracking-[0.18em] text-steel-500">{channel.label}</p>
                      <p className="mt-0.5 text-[13px] text-white">{channel.value}</p>
                    </div>
                    <span className="text-steel-500 transition group-hover:text-ember-400">→</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="panel p-6">
            <p className="eyebrow">Before you write</p>
            <dl className="mt-4 space-y-3 text-[13px]">
              {[
                {
                  q: "Payment approved but no slot?",
                  a: "Open My matches. If the status is 'Under review', it is still queued. Approvals are manual.",
                },
                {
                  q: "Wrong Free Fire UID?",
                  a: "Update it from your profile. UIDs must be unique across the platform.",
                },
                {
                  q: "Roster changes after registering?",
                  a: "Locked once registered. Contact support before the registration deadline.",
                },
              ].map((item) => (
                <div key={item.q}>
                  <dt className="font-medium text-white">{item.q}</dt>
                  <dd className="mt-1 leading-relaxed text-steel-400">{item.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
