"use client";

import { useActionState, useEffect, useState } from "react";
import { Alert, Button, buttonClass, Field, type ButtonVariant } from "@/components/ui";
import { SubmitButton } from "./submit-button";
import { showToast } from "./toast";
import { initialActionState, type ActionState } from "@/lib/action-state";
import { cn } from "@/lib/utils";

export function ConfirmSubmit({
  label,
  title,
  description,
  confirmLabel = "Confirm",
  variant = "danger",
  className,
  action,
  hiddenFields = {},
  extraField,
}: {
  label: string;
  title: string;
  description: string;
  confirmLabel?: string;
  variant?: ButtonVariant;
  className?: string;
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  hiddenFields?: Record<string, string>;
  extraField?: { name: string; label: string; placeholder?: string; required?: boolean };
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(action, initialActionState);

  useEffect(() => {
    if (!state.message) return;
    if (state.ok) {
      showToast(state.message, "success");
      setOpen(false);
    }
  }, [state]);

  return (
    <>
      <button type="button" className={cn(buttonClass(variant, "sm"), className)} onClick={() => setOpen(true)}>
        {label}
      </button>

      {open ? (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="w-full max-w-md rounded-2xl border border-white/12 bg-ink-850 p-6 shadow-2xl"
          >
            <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-steel-400">{description}</p>

            <form action={formAction} className="mt-5 space-y-4">
              {Object.entries(hiddenFields).map(([name, value]) => (
                <input key={name} type="hidden" name={name} value={value} />
              ))}
              {extraField ? (
                <Field label={extraField.label} htmlFor={`confirm-${extraField.name}`}>
                  <textarea
                    id={`confirm-${extraField.name}`}
                    name={extraField.name}
                    required={extraField.required}
                    placeholder={extraField.placeholder}
                    className="input-base min-h-20"
                  />
                </Field>
              ) : null}

              {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}

              <div className="flex justify-end gap-3 pt-1">
                <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <SubmitButton variant={variant === "danger" ? "danger" : "primary"} size="sm" pendingLabel="Working…">
                  {confirmLabel}
                </SubmitButton>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}
