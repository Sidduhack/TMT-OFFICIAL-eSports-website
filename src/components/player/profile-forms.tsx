"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { changePasswordAction, updateProfileAction } from "@/app/actions/auth";
import { Alert, Field, Input, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/client/submit-button";
import { showToast } from "@/components/client/toast";
import { initialActionState } from "@/lib/action-state";
import type { SessionUser } from "@/lib/types";

export function ProfileForm({ user, bio, state: playerState, discord }: { user: SessionUser; bio: string; state: string; discord: string }) {
  const [formState, formAction] = useActionState(updateProfileAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (formState.ok && formState.message) {
      showToast(formState.message, "success");
      router.refresh();
    }
  }, [formState, router]);

  return (
    <form action={formAction} className="space-y-4">
      {formState.message && !formState.ok ? <Alert tone="error">{formState.message}</Alert> : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="fullName" error={formState.errors?.fullName}>
          <Input id="fullName" name="fullName" defaultValue={user.fullName} required />
        </Field>
        <Field label="Phone" htmlFor="phone" error={formState.errors?.phone}>
          <Input id="phone" name="phone" defaultValue={user.phone ?? ""} />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Free Fire IGN" htmlFor="freeFireName" error={formState.errors?.freeFireName}>
          <Input id="freeFireName" name="freeFireName" defaultValue={user.freeFireName ?? ""} required />
        </Field>
        <Field label="Free Fire UID" htmlFor="freeFireUid" error={formState.errors?.freeFireUid}>
          <Input id="freeFireUid" name="freeFireUid" defaultValue={user.freeFireUid ?? ""} inputMode="numeric" required />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Discord tag" htmlFor="discordTag" error={formState.errors?.discordTag}>
          <Input id="discordTag" name="discordTag" defaultValue={discord} placeholder="tmtplayer#0001" />
        </Field>
        <Field label="State" htmlFor="state" error={formState.errors?.state}>
          <Input id="state" name="state" defaultValue={playerState} placeholder="Maharashtra" />
        </Field>
      </div>

      <Field label="Bio" htmlFor="bio" error={formState.errors?.bio} hint="Shown to your team. Max 400 characters.">
        <Textarea id="bio" name="bio" defaultValue={bio} className="min-h-24" />
      </Field>

      <Field label="Profile image" htmlFor="avatar" error={formState.errors?.avatar} hint="JPG/PNG/WebP up to 4MB">
        <input
          id="avatar"
          name="avatar"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-[12px] text-steel-300 file:mr-3 file:rounded-lg file:border-0 file:bg-ember-500/20 file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-ember-200"
        />
      </Field>

      <SubmitButton pendingLabel="Saving…">Save profile</SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, formAction] = useActionState(changePasswordAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction} className="space-y-4">
      {state.message ? <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert> : null}

      <Field label="Current password" htmlFor="currentPassword" error={state.errors?.currentPassword}>
        <Input id="currentPassword" name="currentPassword" type="password" required autoComplete="current-password" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="New password" htmlFor="newPassword" error={state.errors?.newPassword}>
          <Input id="newPassword" name="newPassword" type="password" required autoComplete="new-password" />
        </Field>
        <Field label="Confirm password" htmlFor="confirmPassword" error={state.errors?.confirmPassword}>
          <Input id="confirmPassword" name="confirmPassword" type="password" required autoComplete="new-password" />
        </Field>
      </div>

      <SubmitButton variant="secondary" pendingLabel="Updating…">
        Change password
      </SubmitButton>
    </form>
  );
}
