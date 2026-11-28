"use client";

import { useActionState } from "react";
import { requestPasswordResetAction } from "@/app/actions/auth";
import { Alert, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/client/submit-button";
import { initialActionState } from "@/lib/action-state";

export function ForgotPasswordForm() {
  const [state, formAction] = useActionState(requestPasswordResetAction, initialActionState);

  return (
    <form action={formAction} className="space-y-4">
      {state.message ? <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert> : null}

      <Field label="Email address" htmlFor="email" error={state.errors?.email}>
        <Input id="email" name="email" type="email" required autoComplete="email" placeholder="you@email.com" />
      </Field>

      <SubmitButton className="w-full" size="lg" pendingLabel="Generating link…">
        Send reset link
      </SubmitButton>

      <p className="text-[12px] leading-relaxed text-steel-500">
        Links expire after 30 minutes. If email delivery is not enabled on this deployment, ask an
        administrator to issue a reset link from the admin console.
      </p>
    </form>
  );
}
