import type { Metadata } from "next";
import Link from "next/link";
import { Badge, EmptyState } from "@/components/ui";
import { MarkAllReadButton } from "@/components/player/notification-actions";
import { requireUser } from "@/lib/auth";
import { getNotifications } from "@/lib/queries";
import { formatDateTime, relativeTime } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Notifications" };

const TONE = {
  info: "info",
  success: "success",
  warning: "warning",
  error: "danger",
} as const;

export default async function NotificationsPage() {
  const user = await requireUser();
  const notifications = await getNotifications(user.id);
  const unread = notifications.filter((notification) => !notification.read_at).length;

  return (
    <div className="container-tmt pt-28 sm:pt-32">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Inbox</p>
          <h1 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">Notifications</h1>
          <p className="mt-2 text-sm text-steel-400">
            {unread > 0 ? `${unread} unread update${unread === 1 ? "" : "s"}` : "You are all caught up."}
          </p>
        </div>
        <MarkAllReadButton disabled={unread === 0} />
      </div>

      <div className="mt-8 space-y-2">
        {notifications.length === 0 ? (
          <EmptyState
            title="No notifications yet"
            description="Registration updates, payment decisions, room drops and results will land here."
          />
        ) : (
          notifications.map((notification) => (
            <article
              key={notification.id}
              className={`rounded-xl border px-4 py-4 ${
                notification.read_at
                  ? "border-white/[0.07] bg-white/[0.015]"
                  : "border-ember-500/25 bg-ember-500/[0.04]"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-3">
                  <span
                    className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                      notification.read_at ? "bg-steel-600" : "bg-ember-500"
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white">{notification.title}</p>
                    <p className="mt-1 text-[13px] leading-relaxed text-steel-400">{notification.body}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <span className="text-[10px] uppercase tracking-[0.14em] text-steel-600">
                        {formatDateTime(notification.created_at)} · {relativeTime(notification.created_at)}
                      </span>
                      {notification.link ? (
                        <Link href={notification.link} className="text-[11px] font-medium text-ember-300 hover:text-ember-200">
                          Open →
                        </Link>
                      ) : null}
                    </div>
                  </div>
                </div>
                <Badge tone={TONE[notification.type]}>{notification.type}</Badge>
              </div>
            </article>
          ))
        )}
      </div>
    </div>
  );
}
