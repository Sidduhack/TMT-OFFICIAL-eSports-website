"use client";

import Link from "next/link";
import { useActionState } from "react";
import { registerAction } from "@/app/actions/auth";
import { Alert, Checkbox, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/client/submit-button";
import { initialActionState } from "@/lib/action-state";

export function RegisterForm() {
  const [state, formAction] = useActionState(registerAction, initialActionState);

  return (
    <form action={formAction} className="space-y-4">
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}

      <Field label="Full name" htmlFor="fullName" error={state.errors?.fullName}>
        <Input id="fullName" name="fullName" required autoComplete="name" placeholder="Aarav Sharma" />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email" htmlFor="email" error={state.errors?.email}>
          <Input id="email" name="email" type="email" required autoComplete="email" placeholder="you@email.com" />
        </Field>
        <Field label="WhatsApp / phone" htmlFor="phone" error={state.errors?.phone}>
          <Input id="phone" name="phone" required autoComplete="tel" placeholder="+91 98765 43210" />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Free Fire IGN" htmlFor="freeFireName" error={state.errors?.freeFireName}>
          <Input id="freeFireName" name="freeFireName" required placeholder="TMT•Sniper" />
        </Field>
        <Field label="Free Fire UID" htmlFor="freeFireUid" error={state.errors?.freeFireUid} hint="Found in your FF profile">
          <Input id="freeFireUid" name="freeFireUid" inputMode="numeric" required placeholder="123456789" />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Password" htmlFor="password" error={state.errors?.password} hint="At least 8 characters">
          <Input id="password" name="password" type="password" required autoComplete="new-password" placeholder="••••••••" />
        </Field>
        <Field label="Confirm password" htmlFor="confirmPassword" error={state.errors?.confirmPassword}>
          <Input id="confirmPassword" name="confirmPassword" type="password" required autoComplete="new-password" placeholder="••••••••" />
        </Field>
      </div>

      <Checkbox
        name="acceptTerms"
        required
        label={
          <span>
            I accept the tournament rules, fair-play policy and confirm my Free Fire UID is accurate.
          </span>
        }
      />

      <SubmitButton className="w-full" size="lg" pendingLabel="Creating account…">
        Create player account
      </SubmitButton>

      <p className="pt-1 text-center text-[12px] text-steel-500">
        Already registered?{" "}
        <Link href="/login" className="text-ember-300 hover:text-ember-200">
          Sign in
        </Link>
      </p>
    </form>
  );
}
