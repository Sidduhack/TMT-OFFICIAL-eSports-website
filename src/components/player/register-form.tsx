"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { registerForTournamentAction } from "@/app/actions/tournaments";
import { Alert } from "@/components/ui";
import { SubmitButton } from "@/components/client/submit-button";
import { showToast } from "@/components/client/toast";
import { initialActionState } from "@/lib/action-state";
import { formatINR } from "@/lib/format";

export function RegisterForm({
  tournamentId,
  entryFee,
  teamId,
  teamName,
  disabled,
  label,
}: {
  tournamentId: string;
  entryFee: number;
  teamId?: string | null;
  teamName?: string | null;
  disabled?: boolean;
  label?: string;
}) {
  const [state, formAction] = useActionState(registerForTournamentAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="tournamentId" value={tournamentId} />
      {teamId ? <input type="hidden" name="teamId" value={teamId} /> : null}

      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}

      <SubmitButton className="w-full" size="lg" disabled={disabled} pendingLabel="Reserving slot…">
        {label ?? (entryFee > 0 ? `Register · ${formatINR(entryFee)}` : "Register free")}
      </SubmitButton>

      <p className="text-center text-[11px] leading-relaxed text-steel-500">
        {teamName
          ? `Registering ${teamName}.`
          : entryFee > 0
            ? "Slot is held while the payments team verifies your proof."
            : "Free entry confirms your slot instantly."}
      </p>
    </form>
  );
}
