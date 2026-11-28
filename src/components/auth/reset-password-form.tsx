"use client";

import Link from "next/link";
import { useActionState } from "react";
import { resetPasswordAction } from "@/app/actions/auth";
import { Alert, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/client/submit-button";
import { initialActionState } from "@/lib/action-state";

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction] = useActionState(resetPasswordAction, initialActionState);

  if (state.ok) {
    return (
      <div className="space-y-5">
        <Alert tone="success">{state.message}</Alert>
        <Link href="/login" className="inline-flex text-sm font-semibold text-ember-300 hover:text-ember-200">
          Continue to sign in →
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      <input type="hidden" name="token" value={token} />

      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}

      <Field label="New password" htmlFor="password" error={state.errors?.password} hint="At least 8 characters">
        <Input id="password" name="password" type="password" required autoComplete="new-password" />
      </Field>
      <Field label="Confirm new password" htmlFor="confirmPassword" error={state.errors?.confirmPassword}>
        <Input id="confirmPassword" name="confirmPassword" type="password" required autoComplete="new-password" />
      </Field>

      <SubmitButton className="w-full" size="lg" pendingLabel="Updating…">
        Update password
      </SubmitButton>
    </form>
  );
}
