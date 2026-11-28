"use client";

import { useActionState, useEffect } from "react";
import { sendContactMessageAction } from "@/app/actions/contact";
import { Alert, Field, Input, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/client/submit-button";
import { showToast } from "@/components/client/toast";
import { initialActionState } from "@/lib/action-state";

export function ContactForm() {
  const [state, formAction] = useActionState(sendContactMessageAction, initialActionState);

  useEffect(() => {
    if (state.ok && state.message) showToast(state.message, "success");
  }, [state]);

  return (
    <form action={formAction} className="space-y-4">
      {state.message ? <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert> : null}

      <input type="text" name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name" htmlFor="name" error={state.errors?.name}>
          <Input id="name" name="name" required />
        </Field>
        <Field label="Email" htmlFor="contact-email" error={state.errors?.email}>
          <Input id="contact-email" name="email" type="email" required />
        </Field>
      </div>

      <Field label="Subject" htmlFor="subject" error={state.errors?.subject}>
        <Input id="subject" name="subject" required placeholder="Tournament query, payment issue, partnership…" />
      </Field>

      <Field label="Message" htmlFor="message" error={state.errors?.message}>
        <Textarea id="message" name="message" required placeholder="Tell us what you need help with." />
      </Field>

      <SubmitButton size="lg" pendingLabel="Sending…">
        Send message
      </SubmitButton>
    </form>
  );
}
