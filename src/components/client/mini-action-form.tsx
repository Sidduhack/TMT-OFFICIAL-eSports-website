"use client";

import { useActionState, useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui";
import { SubmitButton } from "./submit-button";
import { showToast } from "./toast";
import { initialActionState, type ActionState } from "@/lib/action-state";
import type { ButtonSize, ButtonVariant } from "@/components/ui";
import { cn } from "@/lib/utils";

export function MiniActionForm({
  action,
  fields = {},
  label,
  pendingLabel,
  variant = "secondary",
  size = "sm",
  className,
  children,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  fields?: Record<string, string>;
  label: string;
  pendingLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children?: ReactNode;
}) {
  const [state, formAction] = useActionState(action, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction} className={cn("space-y-2", className)}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
      <SubmitButton variant={variant} size={size} pendingLabel={pendingLabel ?? "Working…"} className="w-full">
        {label}
      </SubmitButton>
    </form>
  );
}
