"use client";

import { useActionState } from "react";
import { createSuperAdminAction } from "@/app/actions/setup";
import { Alert, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/client/submit-button";
import { initialActionState } from "@/lib/action-state";

export function SetupForm({ requiresToken }: { requiresToken: boolean }) {
  const [state, formAction] = useActionState(createSuperAdminAction, initialActionState);

  return (
    <form action={formAction} className="space-y-4">
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}

      {requiresToken ? (
        <Field label="Setup token" htmlFor="setupToken" error={state.errors?.setupToken} hint="Value of SETUP_TOKEN in the deployment secrets">
          <Input id="setupToken" name="setupToken" type="password" required />
        </Field>
      ) : null}

      <Field label="Full name" htmlFor="fullName" error={state.errors?.fullName}>
        <Input id="fullName" name="fullName" required autoComplete="name" />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email" htmlFor="email" error={state.errors?.email}>
          <Input id="email" name="email" type="email" required autoComplete="email" />
        </Field>
        <Field label="Phone" htmlFor="phone" error={state.errors?.phone}>
          <Input id="phone" name="phone" required />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Free Fire IGN" htmlFor="freeFireName" error={state.errors?.freeFireName}>
          <Input id="freeFireName" name="freeFireName" required />
        </Field>
        <Field label="Free Fire UID" htmlFor="freeFireUid" error={state.errors?.freeFireUid}>
          <Input id="freeFireUid" name="freeFireUid" required inputMode="numeric" />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Password" htmlFor="password" error={state.errors?.password}>
          <Input id="password" name="password" type="password" required autoComplete="new-password" />
        </Field>
        <Field label="Confirm password" htmlFor="confirmPassword" error={state.errors?.confirmPassword}>
          <Input id="confirmPassword" name="confirmPassword" type="password" required autoComplete="new-password" />
        </Field>
      </div>

      <SubmitButton className="w-full" size="lg" pendingLabel="Creating super admin…">
        Create super admin
      </SubmitButton>
    </form>
  );
}
