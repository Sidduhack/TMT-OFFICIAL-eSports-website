"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { markNotificationsReadAction } from "@/app/actions/payments";
import { SubmitButton } from "@/components/client/submit-button";
import { showToast } from "@/components/client/toast";
import { initialActionState } from "@/lib/action-state";

export function MarkAllReadButton({ disabled }: { disabled?: boolean }) {
  const [state, formAction] = useActionState(markNotificationsReadAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction}>
      <SubmitButton variant="secondary" size="sm" disabled={disabled} pendingLabel="Marking…">
        Mark all as read
      </SubmitButton>
    </form>
  );
}
