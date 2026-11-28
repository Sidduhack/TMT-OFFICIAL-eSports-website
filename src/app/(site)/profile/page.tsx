import type { Metadata } from "next";
import { Badge } from "@/components/ui";
import { ProfileForm, PasswordForm } from "@/components/player/profile-forms";
import { requireUser } from "@/lib/auth";
import { getPlayerProfile } from "@/lib/queries";
import { formatDate, initials } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const user = await requireUser();
  const profile = await getPlayerProfile(user.id);

  return (
    <div className="container-tmt pt-28 sm:pt-32">
      <p className="eyebrow">Account</p>
      <h1 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">Player profile</h1>
      <p className="mt-2 max-w-2xl text-sm text-steel-400">
        Your Free Fire identity on TMT. Keep the UID accurate — results and prizes are verified against it.
      </p>

      <div className="mt-8 grid gap-5 lg:grid-cols-[0.7fr_1.3fr] lg:items-start">
        <aside className="panel p-6">
          <div className="flex items-center gap-4">
            <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-ember-500/15 font-display text-xl font-bold text-ember-200">
              {user.avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                initials(user.fullName)
              )}
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-lg font-semibold text-white">{user.fullName}</p>
              <p className="truncate text-[12px] text-steel-400">{user.email}</p>
            </div>
          </div>

          <dl className="mt-6 space-y-3 text-[12px]">
            <div className="flex justify-between gap-3">
              <dt className="text-steel-500">Free Fire IGN</dt>
              <dd className="text-right text-white">{user.freeFireName || "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-steel-500">Free Fire UID</dt>
              <dd className="text-right font-mono text-white">{user.freeFireUid || "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-steel-500">Role</dt>
              <dd>
                <Badge tone="neutral">{user.role.replace(/_/g, " ")}</Badge>
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-steel-500">Member since</dt>
              <dd className="text-right text-white">{profile ? formatDate(profile.created_at) : "—"}</dd>
            </div>
          </dl>

          {profile?.bio ? (
            <p className="mt-5 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-[12px] leading-relaxed text-steel-300">
              {profile.bio}
            </p>
          ) : null}
        </aside>

        <div className="space-y-5">
          <section className="panel p-6">
            <h2 className="font-display text-lg font-semibold text-white">Player details</h2>
            <div className="mt-5">
              <ProfileForm
                user={user}
                bio={profile?.bio ?? ""}
                state={profile?.state ?? ""}
                discord={profile?.discord_tag ?? ""}
              />
            </div>
          </section>

          <section className="panel p-6">
            <h2 className="font-display text-lg font-semibold text-white">Password & security</h2>
            <p className="mt-1 text-[12px] text-steel-400">
              Changing your password signs out every other device.
            </p>
            <div className="mt-5">
              <PasswordForm />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
