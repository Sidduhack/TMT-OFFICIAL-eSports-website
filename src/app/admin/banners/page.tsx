import type { Metadata } from "next";
import { Badge } from "@/components/ui";
import {
  AnnouncementForm,
  BannerForm,
  ContactHandled,
  SponsorDelete,
  SponsorForm,
  VideoDelete,
  VideoForm,
} from "@/components/admin/forms";
import { requireRole } from "@/lib/auth";
import { rolesWith } from "@/lib/rbac";
import { listContactMessages } from "@/lib/admin-queries";
import { all } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import type { BannerRow, SponsorRow, VideoRow } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Content admin" };

export default async function AdminBannersPage() {
  await requireRole(rolesWith("manage_content"));

  const [banners, videos, sponsors, contacts] = await Promise.all([
    all<BannerRow>("SELECT * FROM homepage_banners ORDER BY sort_order ASC, created_at DESC LIMIT 20"),
    all<VideoRow>("SELECT * FROM youtube_videos ORDER BY sort_order ASC, created_at DESC LIMIT 20"),
    all<SponsorRow>("SELECT * FROM sponsors ORDER BY sort_order ASC, created_at DESC LIMIT 20"),
    listContactMessages(),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Homepage</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-white">Content & announcements</h1>
        <p className="mt-1 max-w-2xl text-sm text-steel-400">
          Banners, YouTube showcases, sponsors and platform-wide announcements. Sponsor sections stay hidden
          on the public site until real sponsor records exist.
        </p>
      </div>

      <section className="panel p-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white">Homepage banners</h2>
          <Badge tone="neutral">{banners.length}</Badge>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {banners.map((banner) => (
            <article key={banner.id} className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[13px] font-medium text-white">{banner.title}</p>
                  <p className="text-[11px] text-steel-500">{banner.subtitle}</p>
                </div>
                <Badge tone={banner.active ? "success" : "neutral"}>{banner.active ? "Live" : "Hidden"}</Badge>
              </div>
              {banner.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={banner.image_url} alt="" className="mt-3 h-24 w-full rounded-lg object-cover opacity-80" />
              ) : null}
              <details className="mt-3">
                <summary className="cursor-pointer text-[11px] font-medium text-ember-300">Edit banner</summary>
                <div className="mt-3 border-t border-white/[0.07] pt-3">
                  <BannerForm banner={banner} />
                </div>
              </details>
            </article>
          ))}
        </div>

        <details className="mt-4 rounded-xl border border-dashed border-white/12 p-4">
          <summary className="cursor-pointer text-[12px] font-semibold text-white">+ New homepage banner</summary>
          <div className="mt-4">
            <BannerForm />
          </div>
        </details>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="panel p-5">
          <h2 className="font-display text-base font-semibold text-white">YouTube showcase</h2>
          <p className="mt-1 text-[11px] text-steel-500">
            Videos appear on the homepage in sort order. Empty list shows the official channels instead.
          </p>
          <ul className="mt-3 space-y-1.5">
            {videos.length === 0 ? (
              <li className="text-[12px] text-steel-400">No videos added.</li>
            ) : (
              videos.map((video) => (
                <li key={video.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-[12px] text-white">{video.title}</p>
                    <p className="truncate font-mono text-[10px] text-steel-500">{video.youtube_id}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={video.active ? "success" : "neutral"}>{video.active ? "Live" : "Hidden"}</Badge>
                    <VideoDelete id={video.id} />
                  </div>
                </li>
              ))
            )}
          </ul>
          <div className="mt-4 border-t border-white/[0.07] pt-4">
            <VideoForm />
          </div>
        </section>

        <section className="panel p-5">
          <h2 className="font-display text-base font-semibold text-white">Sponsors</h2>
          <p className="mt-1 text-[11px] text-steel-500">
            The homepage sponsor strip only renders when at least one active sponsor exists.
          </p>
          <ul className="mt-3 space-y-1.5">
            {sponsors.length === 0 ? (
              <li className="text-[12px] text-steel-400">No sponsors recorded.</li>
            ) : (
              sponsors.map((sponsor) => (
                <li key={sponsor.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-[12px] text-white">{sponsor.name}</p>
                    <p className="truncate text-[10px] text-steel-500">{sponsor.tier}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={sponsor.active ? "success" : "neutral"}>{sponsor.active ? "Live" : "Hidden"}</Badge>
                    <SponsorDelete id={sponsor.id} />
                  </div>
                </li>
              ))
            )}
          </ul>
          <div className="mt-4 border-t border-white/[0.07] pt-4">
            <SponsorForm />
          </div>
        </section>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="panel p-5">
          <h2 className="font-display text-base font-semibold text-white">Broadcast announcement</h2>
          <p className="mt-1 text-[11px] text-steel-500">
            Sends a notification to every active player account.
          </p>
          <div className="mt-4">
            <AnnouncementForm />
          </div>
        </section>

        <section className="panel p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-white">Support inbox</h2>
            <Badge tone="neutral">{contacts.filter((message) => !message.handled).length} open</Badge>
          </div>
          <ul className="mt-3 space-y-2">
            {contacts.length === 0 ? (
              <li className="text-[12px] text-steel-400">No contact messages.</li>
            ) : (
              contacts.map((message) => (
                <li key={message.id} className="rounded-lg border border-white/[0.06] px-3 py-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[12px] font-medium text-white">{message.subject}</p>
                      <p className="text-[10px] text-steel-500">
                        {message.name} · {message.email} · {formatDateTime(message.created_at)}
                      </p>
                    </div>
                    {message.handled ? <Badge tone="success">Handled</Badge> : <ContactHandled id={message.id} />}
                  </div>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-steel-400">{message.message}</p>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
