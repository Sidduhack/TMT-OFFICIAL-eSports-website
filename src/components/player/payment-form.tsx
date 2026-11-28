"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { submitPaymentProofAction } from "@/app/actions/payments";
import { Alert, Field, Input, Select } from "@/components/ui";
import { SubmitButton } from "@/components/client/submit-button";
import { showToast } from "@/components/client/toast";
import { initialActionState } from "@/lib/action-state";
import { formatINR } from "@/lib/format";

export function PaymentForm({
  registrationId,
  amount,
  upiId,
  upiName,
  note,
}: {
  registrationId: string;
  amount: number;
  upiId: string;
  upiName: string;
  note: string;
}) {
  const [state, formAction] = useActionState(submitPaymentProofAction, initialActionState);
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      if (state.message) showToast(state.message, "success");
      formRef.current?.reset();
      router.refresh();
    }
  }, [state, router]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-white/10 bg-black/35 p-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-steel-500">Pay via UPI</p>
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="font-mono text-sm text-white">{upiId}</p>
          <p className="font-display text-sm font-semibold text-ember-300">{formatINR(amount)}</p>
        </div>
        <p className="mt-1 text-[11px] text-steel-500">Account: {upiName}</p>
        <p className="mt-3 text-[11px] leading-relaxed text-steel-400">{note}</p>
      </div>

      <form ref={formRef} action={formAction} className="space-y-3">
        <input type="hidden" name="registrationId" value={registrationId} />

        {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}

        <Field label="Transaction reference" htmlFor={`reference-${registrationId}`} error={state.errors?.reference}>
          <Input
            id={`reference-${registrationId}`}
            name="reference"
            required
            placeholder="UPI txn id / UTR"
            autoComplete="off"
          />
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Method" htmlFor={`method-${registrationId}`} error={state.errors?.method}>
            <Select id={`method-${registrationId}`} name="method" defaultValue="upi">
              <option value="upi">UPI</option>
              <option value="bank_transfer">Bank transfer</option>
              <option value="other">Other</option>
            </Select>
          </Field>
          <Field label="Screenshot" htmlFor={`screenshot-${registrationId}`} error={state.errors?.screenshot} hint="JPG/PNG/WebP, max 4MB">
            <input
              id={`screenshot-${registrationId}`}
              name="screenshot"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              required
              className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2.5 text-[12px] text-steel-300 file:mr-3 file:rounded-lg file:border-0 file:bg-ember-500/20 file:px-3 file:py-1.5 file:text-[11px] file:font-semibold file:text-ember-200"
            />
          </Field>
        </div>

        <SubmitButton className="w-full" pendingLabel="Submitting proof…">
          Submit for verification
        </SubmitButton>
      </form>
    </div>
  );
}
