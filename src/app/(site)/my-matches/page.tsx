import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, EmptyState } from "@/components/ui";
import { ConfirmSubmit } from "@/components/client/confirm-submit";
import { cancelRegistrationAction } from "@/app/actions/tournaments";
import { requireUser } from "@/lib/auth";
import { getMyRegistrations } from "@/lib/queries";
import {
  formatDate,
  formatINR,
  formatMatchTime,
  modeLabel,
  paymentStatusMeta,
  registrationStatusMeta,
  relativeTime,
  tournamentStatusMeta,
} from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "My matches" };

export default async function MyMatchesPage() {
  const user = await requireUser();
  const registrations = await getMyRegistrations(user.id);

  const grouped = {
    upcoming: registrations.filter((r) => ["registration_open", "upcoming", "full", "live"].includes(r.tournament_status)),
    past: registrations.filter((r) => ["completed", "cancelled"].includes(r.tournament_status)),
  };

  return (
    <div className="container-tmt pt-28 sm:pt-32">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Your record</p>
          <h1 className="mt-3 font-display text-3xl font-bold text-white sm:text-4xl">My matches</h1>
          <p className="mt-2 text-sm text-steel-400">
            Every registration, payment state and match room in one place.
          </p>
        </div>
        <ButtonLink href="/matches" size="sm">
          Find a tournament
        </ButtonLink>
      </div>

      {registrations.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="You have not registered for a tournament yet"
            description="Pick a solo, duo or squad lobby and lock your first slot."
            action={<ButtonLink href="/matches">Browse tournaments</ButtonLink>}
          />
        </div>
      ) : (
        <div className="mt-8 space-y-10">
          <section>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-steel-500">
              Active & upcoming ({grouped.upcoming.length})
            </h2>
            <div className="mt-4 space-y-3">
              {grouped.upcoming.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-sm text-steel-400">
                  No active registrations.
                </p>
              ) : (
                grouped.upcoming.map((registration) => (
                  <article
                    key={registration.id}
                    className="rounded-2xl border border-white/10 bg-ink-850/70 p-4 sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge tone={registrationStatusMeta[registration.status].tone}>
                            {registrationStatusMeta[registration.status].label}
                          </Badge>
                          <Badge tone={tournamentStatusMeta[registration.tournament_status].tone}>
                            {tournamentStatusMeta[registration.tournament_status].label}
                          </Badge>
                          {registration.payment_status ? (
                            <Badge tone={paymentStatusMeta[registration.payment_status].tone}>
                              Payment: {paymentStatusMeta[registration.payment_status].label}
                            </Badge>
                          ) : null}
                        </div>
                        <Link
                          href={`/matches/${registration.slug}`}
                          className="mt-2 block font-display text-lg font-semibold text-white hover:text-ember-300"
                        >
                          {registration.title}
                        </Link>
                        <p className="mt-1 text-[12px] text-steel-400">
                          {modeLabel(registration.game_mode)} · {formatDate(registration.match_date)} ·{" "}
                          {formatMatchTime(registration.match_time)}
                          {registration.team_name ? ` · Team ${registration.team_name}` : ""}
                        </p>
                        <p className="mt-1 text-[11px] text-steel-500">
                          Registered {relativeTime(registration.created_at)}
                          {registration.slot_no ? ` · Slot #${registration.slot_no}` : ""}
                          {registration.entry_fee > 0 ? ` · ${formatINR(registration.entry_fee)} entry` : " · Free entry"}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {["pending_payment", "rejected"].includes(registration.status) && registration.entry_fee > 0 ? (
                          <ButtonLink href={`/matches/${registration.slug}`} size="sm">
                            Submit payment
                          </ButtonLink>
                        ) : null}
                        {registration.status === "confirmed" && registration.room_ready > 0 ? (
                          <ButtonLink href={`/room/${registration.tournament_id}`} size="sm" variant="secondary">
                            Match room
                          </ButtonLink>
                        ) : null}
                        <ButtonLink href={`/matches/${registration.slug}`} size="sm" variant="ghost">
                          Details
                        </ButtonLink>
                        {["pending_payment", "under_review", "confirmed"].includes(registration.status) &&
                        registration.tournament_status !== "live" ? (
                          <ConfirmSubmit
                            label="Cancel"
                            title="Cancel this registration?"
                            description="Your slot is released immediately. Approved payments are marked for manual refund."
                            confirmLabel="Yes, cancel"
                            action={cancelRegistrationAction}
                            hiddenFields={{ registrationId: registration.id }}
                          />
                        ) : null}
                      </div>
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>

          <section>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.22em] text-steel-500">
              History ({grouped.past.length})
            </h2>
            <div className="mt-4 space-y-2">
              {grouped.past.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-sm text-steel-400">
                  Completed matches will appear here with your published results.
                </p>
              ) : (
                grouped.past.map((registration) => (
                  <div
                    key={registration.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.015] px-4 py-3"
                  >
                    <div className="min-w-0">
                      <Link href={`/matches/${registration.slug}`} className="text-[13px] font-medium text-white hover:text-ember-300">
                        {registration.title}
                      </Link>
                      <p className="text-[11px] text-steel-500">
                        {formatDate(registration.match_date)} · {modeLabel(registration.game_mode)}
                        {registration.team_name ? ` · ${registration.team_name}` : ""}
                      </p>
                    </div>
                    <Badge tone={registrationStatusMeta[registration.status].tone}>
                      {registrationStatusMeta[registration.status].label}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
