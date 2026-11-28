"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginAction } from "@/app/actions/auth";
import { Alert, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/client/submit-button";
import { initialActionState } from "@/lib/action-state";

export function LoginForm({ next }: { next?: string }) {
  const [state, formAction] = useActionState(loginAction, initialActionState);

  return (
    <form action={formAction} className="space-y-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}

      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}

      <Field label="Email address" htmlFor="email" error={state.errors?.email}>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@email.com" />
      </Field>

      <Field label="Password" htmlFor="password" error={state.errors?.password}>
        <Input id="password" name="password" type="password" autoComplete="current-password" required placeholder="••••••••" />
      </Field>

      <div className="flex items-center justify-between pt-1">
        <Link href="/forgot-password" className="text-[12px] text-steel-400 hover:text-white">
          Forgot password?
        </Link>
        <Link href="/register" className="text-[12px] text-ember-300 hover:text-ember-200">
          Create account
        </Link>
      </div>

      <SubmitButton className="w-full" size="lg" pendingLabel="Signing in…">
        Enter the arena
      </SubmitButton>
    </form>
  );
}
