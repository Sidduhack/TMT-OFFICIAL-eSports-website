import Link from "next/link";
import { Alert, Badge, ButtonLink, Divider } from "@/components/ui";
import { ConfirmSubmit } from "@/components/client/confirm-submit";
import { RegisterForm } from "./register-form";
import { PaymentForm } from "./payment-form";
import { RoomCredentials } from "./room-credentials";
import { cancelRegistrationAction } from "@/app/actions/tournaments";
import type { PaymentRow, RegistrationRow, SessionUser } from "@/lib/types";
import type { TeamContext, TournamentWithCounts } from "@/lib/queries";
import {
  availableSlots,
  formatDateTime,
  formatINR,
  isRegistrationOpen,
  paymentStatusMeta,
  registrationStatusMeta,
  teamSizeFor,
} from "@/lib/format";

export function RegistrationPanel({
  tournament,
  user,
  registration,
  payment,
  team,
  roomPublished,
  settings,
}: {
  tournament: TournamentWithCounts;
  user: SessionUser | null;
  registration: RegistrationRow | null;
  payment: PaymentRow | null;
  team: TeamContext | null;
  roomPublished: boolean;
  settings: Record<string, string>;
}) {
  const slots = availableSlots(tournament);
  const open = isRegistrationOpen(tournament);
  const isTeamMode = tournament.game_mode !== "solo";
  const required = teamSizeFor(tournament.game_mode);

  return (
    <aside className="glass-strong rounded-2xl p-5">
      <div className="flex items-center justify-between">
        <p className="eyebrow">Entry</p>
        <p className="font-display text-xl font-semibold text-white">
          {tournament.entry_fee === 0 ? "Free" : formatINR(tournament.entry_fee)}
        </p>
      </div>

      <div className="mt-4 space-y-2 text-[12px]">
        <Row label="Prize pool" value={formatINR(tournament.prize_pool)} strong />
        <Row label="Slots" value={`${tournament.confirmed_count ?? 0}/${tournament.max_slots}`} />
        <Row label="Available" value={slots > 0 ? `${slots} left` : "Full"} />
        <Row label="Format" value={tournament.game_mode.toUpperCase()} />
        <Row label="Registration closes" value={formatDateTime(tournament.registration_deadline)} />
      </div>

      <Divider className="my-4" />

      {!user ? (
        <div className="space-y-3">
          <p className="text-[13px] leading-relaxed text-steel-300">
            Sign in with your player account to lock a slot in this lobby.
          </p>
          <ButtonLink href={`/login?next=/matches/${tournament.slug}`} className="w-full">
            Sign in to register
          </ButtonLink>
          <ButtonLink href="/register" variant="secondary" className="w-full">
            Create account
          </ButtonLink>
        </div>
      ) : registration ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[13px] font-medium text-white">Your registration</p>
            <Badge tone={registrationStatusMeta[registration.status].tone}>
              {registrationStatusMeta[registration.status].label}
            </Badge>
          </div>

          {registration.slot_no ? (
            <p className="text-[12px] text-steel-400">
              Slot <span className="font-semibold text-white">#{registration.slot_no}</span>
            </p>
          ) : null}

          {payment ? (
            <div className="rounded-xl border border-white/10 bg-black/30 p-3">
              <div className="flex items-center justify-between">
                <p className="text-[10px] uppercase tracking-[0.16em] text-steel-500">Payment</p>
                <Badge tone={paymentStatusMeta[payment.status].tone}>{paymentStatusMeta[payment.status].label}</Badge>
              </div>
              <p className="mt-2 font-mono text-[11px] text-steel-300">Ref: {payment.reference}</p>
              {payment.admin_note ? (
                <p className="mt-1 text-[11px] leading-relaxed text-steel-400">Note: {payment.admin_note}</p>
              ) : null}
            </div>
          ) : null}

          {registration.status === "confirmed" ? (
            <div className="space-y-3">
              <Alert tone="success">
                You are confirmed. {roomPublished ? "Room details are live below." : "Room credentials drop before the match."}
              </Alert>
              {roomPublished ? <RoomCredentials tournamentId={tournament.id} /> : null}
              <ButtonLink href={`/room/${tournament.id}`} variant="secondary" className="w-full">
                Open match room
              </ButtonLink>
            </div>
          ) : null}

          {registration.status === "under_review" ? (
            <Alert tone="info">
              Payment proof received. The payments team verifies entries manually — you will be notified once approved.
            </Alert>
          ) : null}

          {["pending_payment", "rejected"].includes(registration.status) && tournament.entry_fee > 0 ? (
            <PaymentForm
              registrationId={registration.id}
              amount={tournament.entry_fee}
              upiId={settings["payments.upi_id"] ?? ""}
              upiName={settings["payments.upi_name"] ?? ""}
              note={settings["payments.note"] ?? ""}
            />
          ) : null}

          {["pending_payment", "under_review", "rejected", "confirmed"].includes(registration.status) && open ? (
            <ConfirmSubmit
              label="Cancel registration"
              title="Cancel this registration?"
              description="Your slot is released immediately. Approved payments are marked for manual refund by the payments team."
              confirmLabel="Cancel registration"
              action={cancelRegistrationAction}
              hiddenFields={{ registrationId: registration.id }}
              className="w-full"
            />
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          {open ? (
            isTeamMode ? (
              team ? (
                <div className="space-y-3">
                  <div className="rounded-xl border border-white/10 bg-black/30 p-3">
                    <p className="text-[10px] uppercase tracking-[0.16em] text-steel-500">Your team</p>
                    <p className="mt-1 font-display text-sm font-semibold text-white">{team.team.name}</p>
                    <p className="text-[11px] text-steel-400">
                      {team.members.length}/{required} ready
                      {team.members.length > required ? ` · ${team.members.length} roster` : ""}
                    </p>
                  </div>
                  {team.isLeader ? (
                    <RegisterForm
                      tournamentId={tournament.id}
                      entryFee={tournament.entry_fee}
                      teamId={team.team.id}
                      teamName={team.team.name}
                      disabled={team.members.length < required}
                      label={team.members.length < required ? `Need ${required - team.members.length} more player(s)` : undefined}
                    />
                  ) : (
                    <Alert tone="info">Only the team leader can register this roster.</Alert>
                  )}
                  <ButtonLink href={`/team?tournament=${tournament.id}`} variant="secondary" className="w-full">
                    Manage team
                  </ButtonLink>
                </div>
              ) : (
                <div className="space-y-3">
                  <Alert tone="info">
                    This is a {tournament.game_mode} tournament. Create a team of at least {required} players to register.
                  </Alert>
                  <ButtonLink href={`/team?tournament=${tournament.id}`} className="w-full">
                    Create or join a team
                  </ButtonLink>
                </div>
              )
            ) : (
              <RegisterForm tournamentId={tournament.id} entryFee={tournament.entry_fee} />
            )
          ) : (
            <Alert tone="warning">
              {slots === 0
                ? "All slots are taken for this tournament."
                : "Registration is closed for this tournament. Follow the schedule for the next drop."}
            </Alert>
          )}
        </div>
      )}

      <p className="mt-4 border-t border-white/[0.07] pt-3 text-[10px] leading-relaxed text-steel-500">
        Room credentials are only released to confirmed participants and every view is logged.{" "}
        <Link href="/about" className="text-steel-400 underline-offset-2 hover:underline">
          Fair play policy
        </Link>
      </p>
    </aside>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-steel-500">{label}</span>
      <span className={strong ? "font-semibold text-ember-300" : "text-white"}>{value}</span>
    </div>
  );
}
