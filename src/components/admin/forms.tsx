"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  broadcastAnnouncementAction,
  changePlayerRoleAction,
  changeTournamentStatusAction,
  deleteBannerAction,
  deleteSponsorAction,
  deleteVideoAction,
  issueResetLinkAction,
  markContactHandledAction,
  publishResultsAction,
  saveBannerAction,
  saveResultAction,
  saveRoomAction,
  saveSettingsAction,
  saveSponsorAction,
  saveTournamentAction,
  saveVideoAction,
  setPlayerStatusAction,
} from "@/app/actions/admin";
import { reviewPaymentAction } from "@/app/actions/payments";
import { Alert, Checkbox, Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/client/submit-button";
import { ConfirmSubmit } from "@/components/client/confirm-submit";
import { MiniActionForm } from "@/components/client/mini-action-form";
import { showToast } from "@/components/client/toast";
import { initialActionState } from "@/lib/action-state";
import type { RoomRow, TournamentRow, TournamentStatus } from "@/lib/types";

/* ------------------------------ tournaments ------------------------------ */

export function TournamentForm({ tournament }: { tournament?: TournamentRow | null }) {
  const [state, formAction] = useActionState(saveTournamentAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction} className="space-y-4">
      {tournament ? <input type="hidden" name="id" value={tournament.id} /> : null}
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}

      <Field label="Tournament title" htmlFor="t-title" error={state.errors?.title}>
        <Input id="t-title" name="title" required defaultValue={tournament?.title ?? ""} placeholder="TMT Sunday Showdown" />
      </Field>

      <Field label="Description" htmlFor="t-description" error={state.errors?.description}>
        <Textarea id="t-description" name="description" required defaultValue={tournament?.description ?? ""} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Format" htmlFor="t-mode" error={state.errors?.gameMode}>
          <Select id="t-mode" name="gameMode" defaultValue={tournament?.game_mode ?? "squad"}>
            <option value="solo">Solo</option>
            <option value="duo">Duo</option>
            <option value="squad">Squad</option>
          </Select>
        </Field>
        <Field label="Map" htmlFor="t-map" error={state.errors?.mapSelection}>
          <Input id="t-map" name="mapSelection" defaultValue={tournament?.map_selection ?? ""} placeholder="Bermuda Remastered" />
        </Field>
        <Field label="Max slots" htmlFor="t-slots" error={state.errors?.maxSlots}>
          <Input id="t-slots" name="maxSlots" type="number" min={1} required defaultValue={tournament?.max_slots ?? 48} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Match date" htmlFor="t-date" error={state.errors?.matchDate}>
          <Input id="t-date" name="matchDate" type="date" required defaultValue={tournament?.match_date ?? ""} />
        </Field>
        <Field label="Match time (IST)" htmlFor="t-time" error={state.errors?.matchTime}>
          <Input id="t-time" name="matchTime" type="time" required defaultValue={tournament?.match_time ?? "20:00"} />
        </Field>
        <Field label="Registration deadline" htmlFor="t-deadline" error={state.errors?.registrationDeadline}>
          <Input
            id="t-deadline"
            name="registrationDeadline"
            type="datetime-local"
            required
            defaultValue={tournament ? toLocalInput(tournament.registration_deadline) : ""}
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Entry fee (₹)" htmlFor="t-fee" error={state.errors?.entryFee}>
          <Input id="t-fee" name="entryFee" type="number" min={0} required defaultValue={tournament?.entry_fee ?? 0} />
        </Field>
        <Field label="Prize pool (₹)" htmlFor="t-prize" error={state.errors?.prizePool}>
          <Input id="t-prize" name="prizePool" type="number" min={0} required defaultValue={tournament?.prize_pool ?? 0} />
        </Field>
        <Field label="Status" htmlFor="t-status" error={state.errors?.status}>
          <Select id="t-status" name="status" defaultValue={tournament?.status ?? "draft"}>
            {["draft", "upcoming", "registration_open", "full", "live", "completed", "cancelled"].map((status) => (
              <option key={status} value={status}>
                {status.replace(/_/g, " ")}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <Field label="Rules" htmlFor="t-rules" error={state.errors?.rules} hint="One rule per line. Shown on the public tournament page.">
        <Textarea id="t-rules" name="rules" className="min-h-32" defaultValue={tournament?.rules ?? ""} />
      </Field>

      <Field label="Banner image" htmlFor="t-banner" error={state.errors?.banner} hint="JPG/PNG/WebP up to 4MB. Leave empty to keep the current banner.">
        <input
          id="t-banner"
          name="banner"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-[12px] text-steel-300 file:mr-3 file:rounded-lg file:border-0 file:bg-ember-500/20 file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-ember-200"
        />
      </Field>

      <Checkbox name="isFeatured" defaultChecked={Boolean(tournament?.is_featured)} label="Feature this tournament on the homepage" />

      <SubmitButton pendingLabel="Saving…">{tournament ? "Save tournament" : "Create tournament"}</SubmitButton>
    </form>
  );
}

function toLocalInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset();
  const local = new Date(date.getTime() - offset * 60_000);
  return local.toISOString().slice(0, 16);
}

export function TournamentStatusForm({ tournamentId, status }: { tournamentId: string; status: TournamentStatus }) {
  const [state, formAction] = useActionState(changeTournamentStatusAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction} className="flex items-center gap-1.5">
      <input type="hidden" name="tournamentId" value={tournamentId} />
      <Select name="status" defaultValue={status} className="h-8 w-40 px-2 text-[11px]">
        {["draft", "upcoming", "registration_open", "full", "live", "completed", "cancelled"].map((value) => (
          <option key={value} value={value}>
            {value.replace(/_/g, " ")}
          </option>
        ))}
      </Select>
      <SubmitButton size="sm" variant="ghost" pendingLabel="…">
        Set
      </SubmitButton>
    </form>
  );
}

/* --------------------------------- rooms --------------------------------- */

export function RoomForm({ tournamentId, room }: { tournamentId: string; room: RoomRow | null }) {
  const [state, formAction] = useActionState(saveRoomAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="tournamentId" value={tournamentId} />
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Room ID" htmlFor="room-code" error={state.errors?.roomCode}>
          <Input id="room-code" name="roomCode" required defaultValue={room?.room_code ?? ""} placeholder="FF custom room id" />
        </Field>
        <Field label="Room password" htmlFor="room-password" error={state.errors?.roomPassword}>
          <Input id="room-password" name="roomPassword" required defaultValue={room?.room_password ?? ""} />
        </Field>
      </div>

      <Field label="Instructions" htmlFor="room-instructions">
        <Textarea id="room-instructions" name="instructions" className="min-h-20" defaultValue={room?.instructions ?? ""} />
      </Field>

      <Checkbox name="published" defaultChecked={Boolean(room?.published)} label="Publish credentials to confirmed participants" />

      <SubmitButton pendingLabel="Saving…">Save room</SubmitButton>
    </form>
  );
}

/* -------------------------------- results -------------------------------- */

export function ResultForm({
  tournamentId,
  participants,
}: {
  tournamentId: string;
  participants: Array<{ registration_id: string; label: string }>;
}) {
  const [state, formAction] = useActionState(saveResultAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  if (participants.length === 0) {
    return <Alert tone="info">No confirmed participants yet. Results can only be entered for confirmed entries.</Alert>;
  }

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="tournamentId" value={tournamentId} />
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}

      <Field label="Entry" htmlFor="result-registration" error={state.errors?.registrationId}>
        <Select id="result-registration" name="registrationId" required defaultValue="">
          <option value="" disabled>
            Select team / player
          </option>
          {participants.map((participant) => (
            <option key={participant.registration_id} value={participant.registration_id}>
              {participant.label}
            </option>
          ))}
        </Select>
      </Field>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Kills" htmlFor="result-kills" error={state.errors?.kills}>
          <Input id="result-kills" name="kills" type="number" min={0} required defaultValue={0} />
        </Field>
        <Field label="Placement" htmlFor="result-placement" error={state.errors?.placement}>
          <Input id="result-placement" name="placement" type="number" min={1} required defaultValue={1} />
        </Field>
        <Field label="Placement points" htmlFor="result-points" error={state.errors?.placementPoints}>
          <Input id="result-points" name="placementPoints" type="number" min={0} required defaultValue={0} />
        </Field>
      </div>

      <Field label="Result screenshot" htmlFor="result-shot" error={state.errors?.screenshot} hint="Optional. JPG/PNG/WebP up to 4MB.">
        <input
          id="result-shot"
          name="screenshot"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-[12px] text-steel-300 file:mr-3 file:rounded-lg file:border-0 file:bg-ember-500/20 file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-ember-200"
        />
      </Field>

      <SubmitButton pendingLabel="Saving result…">Save result</SubmitButton>
    </form>
  );
}

export function PublishResultsButtons({ tournamentId, published }: { tournamentId: string; published: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      <MiniActionForm
        action={publishResultsAction}
        fields={{ tournamentId, publish: "1" }}
        label={published ? "Re-publish results" : "Publish results"}
        pendingLabel="Publishing…"
        variant="primary"
        className="w-auto"
      />
      {published ? (
        <MiniActionForm
          action={publishResultsAction}
          fields={{ tournamentId, publish: "0" }}
          label="Unpublish"
          pendingLabel="Hiding…"
          variant="secondary"
          className="w-auto"
        />
      ) : null}
    </div>
  );
}

/* -------------------------------- payments ------------------------------- */

export function PaymentReview({ paymentId }: { paymentId: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ConfirmSubmit
        label="Approve"
        title="Approve this payment?"
        description="The registration is confirmed and a slot is assigned immediately. The player is notified."
        confirmLabel="Approve & confirm slot"
        variant="primary"
        action={reviewPaymentAction}
        hiddenFields={{ paymentId, decision: "approve" }}
      />
      <ConfirmSubmit
        label="Reject"
        title="Reject this payment?"
        description="The player can submit a new transaction reference. Add a short reason so they know what went wrong."
        confirmLabel="Reject payment"
        action={reviewPaymentAction}
        hiddenFields={{ paymentId, decision: "reject" }}
        extraField={{ name: "adminNote", label: "Reason (sent to the player)", required: true, placeholder: "Screenshot does not match the reference" }}
      />
      <ConfirmSubmit
        label="Refund"
        title="Mark as refunded?"
        description="Cancels the registration and marks the entry for a manual refund. Payments are never moved automatically."
        confirmLabel="Mark refunded"
        action={reviewPaymentAction}
        hiddenFields={{ paymentId, decision: "refund" }}
        extraField={{ name: "adminNote", label: "Refund note (internal)", placeholder: "Refunded via UPI on 12 Dec" }}
      />
    </div>
  );
}

/* --------------------------------- players -------------------------------- */

export function PlayerStatusActions({ playerId, status }: { playerId: string; status: string }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {status === "active" ? (
        <ConfirmSubmit
          label="Suspend"
          title="Suspend this account?"
          description="The player is signed out everywhere and cannot register or access match rooms until restored."
          confirmLabel="Suspend account"
          action={setPlayerStatusAction}
          hiddenFields={{ playerId, status: "suspended" }}
        />
      ) : (
        <MiniActionForm
          action={setPlayerStatusAction}
          fields={{ playerId, status: "active" }}
          label="Restore"
          pendingLabel="Restoring…"
          variant="secondary"
          className="w-auto"
        />
      )}
    </div>
  );
}

export function PlayerRoleForm({ playerId, role }: { playerId: string; role: string }) {
  return (
    <MiniActionForm action={changePlayerRoleAction} fields={{ playerId }} label="Update role" pendingLabel="Saving…" className="w-full">
      <Select name="role" defaultValue={role} className="h-9 text-[11px]">
        {["player", "tournament_manager", "payment_manager", "admin", "super_admin"].map((value) => (
          <option key={value} value={value}>
            {value.replace(/_/g, " ")}
          </option>
        ))}
      </Select>
    </MiniActionForm>
  );
}

export function IssueResetLink({ playerId }: { playerId: string }) {
  const [state, formAction] = useActionState(issueResetLinkAction, initialActionState);

  return (
    <div className="w-full">
      <form action={formAction}>
        <input type="hidden" name="playerId" value={playerId} />
        <SubmitButton size="sm" variant="ghost" pendingLabel="Generating…">
          Reset link
        </SubmitButton>
      </form>
      {state.message ? (
        <div className="mt-1.5">
          <Alert tone={state.ok ? "info" : "error"}>
            <span className="block break-all text-[10px] leading-relaxed">{state.message}</span>
          </Alert>
        </div>
      ) : null}
    </div>
  );
}

/* --------------------------------- content -------------------------------- */

type BannerInput = {
  id: string;
  title: string;
  subtitle: string | null;
  image_url: string | null;
  cta_label: string | null;
  cta_href: string | null;
  badge: string | null;
  active: number;
};

export function BannerForm({ banner }: { banner?: BannerInput | null }) {
  const [state, formAction] = useActionState(saveBannerAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction} className="space-y-3">
      {banner ? <input type="hidden" name="id" value={banner.id} /> : null}
      {banner?.image_url ? <input type="hidden" name="existingImage" value={banner.image_url} /> : null}
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}

      <Field label="Title" htmlFor={`banner-title-${banner?.id ?? "new"}`} error={state.errors?.title}>
        <Input id={`banner-title-${banner?.id ?? "new"}`} name="title" required defaultValue={banner?.title ?? ""} />
      </Field>
      <Field label="Subtitle" htmlFor={`banner-sub-${banner?.id ?? "new"}`}>
        <Input id={`banner-sub-${banner?.id ?? "new"}`} name="subtitle" defaultValue={banner?.subtitle ?? ""} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Badge" htmlFor={`banner-badge-${banner?.id ?? "new"}`}>
          <Input id={`banner-badge-${banner?.id ?? "new"}`} name="badge" defaultValue={banner?.badge ?? ""} />
        </Field>
        <Field label="CTA label" htmlFor={`banner-cta-${banner?.id ?? "new"}`}>
          <Input id={`banner-cta-${banner?.id ?? "new"}`} name="ctaLabel" defaultValue={banner?.cta_label ?? ""} />
        </Field>
        <Field label="CTA link" htmlFor={`banner-href-${banner?.id ?? "new"}`}>
          <Input id={`banner-href-${banner?.id ?? "new"}`} name="ctaHref" defaultValue={banner?.cta_href ?? ""} placeholder="/matches" />
        </Field>
      </div>
      <Field label="Image" htmlFor={`banner-image-${banner?.id ?? "new"}`} hint="JPG/PNG/WebP up to 4MB">
        <input
          id={`banner-image-${banner?.id ?? "new"}`}
          name="image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-[12px] text-steel-300 file:mr-3 file:rounded-lg file:border-0 file:bg-ember-500/20 file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-ember-200"
        />
      </Field>
      <Checkbox name="active" defaultChecked={banner ? Boolean(banner.active) : true} label="Active" />
      <div className="flex flex-wrap gap-2">
        <SubmitButton pendingLabel="Saving…">{banner ? "Update banner" : "Add banner"}</SubmitButton>
        {banner ? (
          <ConfirmSubmit
            label="Delete"
            title="Delete this banner?"
            description="The banner and its uploaded image are removed permanently."
            confirmLabel="Delete banner"
            action={deleteBannerAction}
            hiddenFields={{ id: banner.id }}
          />
        ) : null}
      </div>
    </form>
  );
}

export function VideoForm() {
  const [state, formAction] = useActionState(saveVideoAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction} className="space-y-3">
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
      <Field label="Video title" htmlFor="video-title" error={state.errors?.title}>
        <Input id="video-title" name="title" required placeholder="TMT Grand Finals — full recap" />
      </Field>
      <Field label="YouTube video ID or URL" htmlFor="video-id" error={state.errors?.youtubeId}>
        <Input id="video-id" name="youtubeId" required placeholder="https://youtu.be/xxxxxxxxxxx" />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Sort order" htmlFor="video-order">
          <Input id="video-order" name="sortOrder" type="number" defaultValue={0} />
        </Field>
        <div className="flex items-end pb-2">
          <Checkbox name="active" defaultChecked label="Show on homepage" />
        </div>
      </div>
      <SubmitButton pendingLabel="Saving…">Add video</SubmitButton>
    </form>
  );
}

export function VideoDelete({ id }: { id: string }) {
  return (
    <MiniActionForm action={deleteVideoAction} fields={{ id }} label="Remove" pendingLabel="Removing…" variant="ghost" className="w-auto" />
  );
}

export function SponsorForm() {
  const [state, formAction] = useActionState(saveSponsorAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction} className="space-y-3">
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
      <Field label="Sponsor name" htmlFor="sponsor-name" error={state.errors?.name}>
        <Input id="sponsor-name" name="name" required />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Website" htmlFor="sponsor-url">
          <Input id="sponsor-url" name="websiteUrl" placeholder="https://" />
        </Field>
        <Field label="Tier" htmlFor="sponsor-tier">
          <Input id="sponsor-tier" name="tier" placeholder="title / partner" />
        </Field>
      </div>
      <Field label="Logo" htmlFor="sponsor-logo" hint="Optional. JPG/PNG/WebP up to 4MB.">
        <input
          id="sponsor-logo"
          name="logo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-[12px] text-steel-300 file:mr-3 file:rounded-lg file:border-0 file:bg-ember-500/20 file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-ember-200"
        />
      </Field>
      <Checkbox name="active" defaultChecked label="Show on homepage" />
      <SubmitButton pendingLabel="Saving…">Add sponsor</SubmitButton>
    </form>
  );
}

export function SponsorDelete({ id }: { id: string }) {
  return (
    <MiniActionForm action={deleteSponsorAction} fields={{ id }} label="Remove" pendingLabel="Removing…" variant="ghost" className="w-auto" />
  );
}

export function AnnouncementForm() {
  const [state, formAction] = useActionState(broadcastAnnouncementAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction} className="space-y-3">
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
      <Field label="Title" htmlFor="announcement-title">
        <Input id="announcement-title" name="title" required maxLength={140} />
      </Field>
      <Field label="Message" htmlFor="announcement-body">
        <Textarea id="announcement-body" name="body" required maxLength={900} />
      </Field>
      <SubmitButton pendingLabel="Sending…">Send to all players</SubmitButton>
    </form>
  );
}

export function ContactHandled({ id }: { id: string }) {
  return (
    <MiniActionForm
      action={markContactHandledAction}
      fields={{ id }}
      label="Mark handled"
      pendingLabel="Saving…"
      variant="ghost"
      className="w-auto"
    />
  );
}

/* -------------------------------- settings -------------------------------- */

export function SettingsForm({ settings }: { settings: Record<string, string> }) {
  const [state, formAction] = useActionState(saveSettingsAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction} className="space-y-5">
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}

      <div>
        <p className="eyebrow mb-3">Payments</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="UPI ID" htmlFor="s-upi">
            <Input id="s-upi" name="upiId" defaultValue={settings["payments.upi_id"] ?? ""} />
          </Field>
          <Field label="UPI account name" htmlFor="s-upiname">
            <Input id="s-upiname" name="upiName" defaultValue={settings["payments.upi_name"] ?? ""} />
          </Field>
        </div>
        <div className="mt-3">
          <Field label="Payment instructions" htmlFor="s-paynote">
            <Textarea id="s-paynote" name="paymentNote" className="min-h-20" defaultValue={settings["payments.note"] ?? ""} />
          </Field>
        </div>
        <div className="mt-3">
          <Checkbox
            name="registrationPaused"
            defaultChecked={settings["tournaments.registration_paused"] === "true"}
            label="Pause all new tournament registrations"
          />
        </div>
      </div>

      <div>
        <p className="eyebrow mb-3">Site & support</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Support email" htmlFor="s-support">
            <Input id="s-support" name="supportEmail" type="email" defaultValue={settings["site.support_email"] ?? ""} />
          </Field>
          <Field label="Contact phone" htmlFor="s-phone">
            <Input id="s-phone" name="contactPhone" defaultValue={settings["site.contact_phone"] ?? ""} />
          </Field>
          <Field label="Discord URL" htmlFor="s-discord">
            <Input id="s-discord" name="discordUrl" defaultValue={settings["site.discord_url"] ?? ""} />
          </Field>
          <Field label="Instagram URL" htmlFor="s-instagram">
            <Input id="s-instagram" name="instagramUrl" defaultValue={settings["site.instagram_url"] ?? ""} />
          </Field>
          <Field label="Main YouTube URL" htmlFor="s-youtube">
            <Input id="s-youtube" name="youtubeMain" defaultValue={settings["site.youtube_main"] ?? ""} />
          </Field>
        </div>
      </div>

      <SubmitButton pendingLabel="Saving…">Save settings</SubmitButton>
    </form>
  );
}
