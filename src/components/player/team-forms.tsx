"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  cancelInvitationAction,
  createTeamAction,
  deleteTeamAction,
  invitePlayerAction,
  leaveTeamAction,
  removeTeamMemberAction,
  respondToInvitationAction,
  transferLeadershipAction,
} from "@/app/actions/tournaments";
import { Alert, Field, Input, Select } from "@/components/ui";
import { SubmitButton } from "@/components/client/submit-button";
import { showToast } from "@/components/client/toast";
import { initialActionState } from "@/lib/action-state";
import type { TeamMemberInfo } from "@/lib/queries";

export function CreateTeamForm({
  tournaments,
  defaultTournamentId,
}: {
  tournaments: Array<{ id: string; title: string; game_mode: string }>;
  defaultTournamentId?: string;
}) {
  const [state, formAction] = useActionState(createTeamAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  if (tournaments.length === 0) {
    return (
      <Alert tone="info">
        No team tournaments are open for registration right now. Solo lobbies are always available.
      </Alert>
    );
  }

  return (
    <form action={formAction} className="space-y-3">
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}

      <Field label="Tournament" htmlFor="team-tournament">
        <Select id="team-tournament" name="tournamentId" defaultValue={defaultTournamentId ?? tournaments[0]?.id} required>
          {tournaments.map((tournament) => (
            <option key={tournament.id} value={tournament.id}>
              {tournament.title} · {tournament.game_mode.toUpperCase()}
            </option>
          ))}
        </Select>
      </Field>

      <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
        <Field label="Team name" htmlFor="team-name" error={state.errors?.name}>
          <Input id="team-name" name="name" required placeholder="TMT Regulators" />
        </Field>
        <Field label="Tag" htmlFor="team-tag" error={state.errors?.tag}>
          <Input id="team-tag" name="tag" placeholder="TMT" maxLength={6} />
        </Field>
      </div>

      <SubmitButton pendingLabel="Creating…">Create team</SubmitButton>
    </form>
  );
}

export function InvitePlayerForm({ teamId }: { teamId: string }) {
  const [state, formAction] = useActionState(invitePlayerAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="teamId" value={teamId} />
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
      <div className="flex gap-2">
        <Input name="identifier" required placeholder="Player email or Free Fire UID" className="h-10" />
        <SubmitButton size="sm" pendingLabel="Sending…" className="shrink-0">
          Invite
        </SubmitButton>
      </div>
    </form>
  );
}

export function InvitationActions({ invitationId }: { invitationId: string }) {
  const [acceptState, acceptAction] = useActionState(respondToInvitationAction, initialActionState);
  const [rejectState, rejectAction] = useActionState(respondToInvitationAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    const message = acceptState.ok ? acceptState.message : rejectState.ok ? rejectState.message : null;
    if (message) {
      showToast(message, "success");
      router.refresh();
    }
  }, [acceptState, rejectState, router]);

  return (
    <div className="flex flex-wrap gap-2">
      <form action={acceptAction}>
        <input type="hidden" name="invitationId" value={invitationId} />
        <input type="hidden" name="decision" value="accept" />
        <SubmitButton size="sm" pendingLabel="Joining…">
          Accept
        </SubmitButton>
      </form>
      <form action={rejectAction}>
        <input type="hidden" name="invitationId" value={invitationId} />
        <input type="hidden" name="decision" value="reject" />
        <SubmitButton size="sm" variant="ghost" pendingLabel="Declining…">
          Decline
        </SubmitButton>
      </form>
      {acceptState.message && !acceptState.ok ? <Alert tone="error">{acceptState.message}</Alert> : null}
      {rejectState.message && !rejectState.ok ? <Alert tone="error">{rejectState.message}</Alert> : null}
    </div>
  );
}

export function CancelInvitationAction({ invitationId }: { invitationId: string }) {
  const [state, formAction] = useActionState(cancelInvitationAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "info");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction}>
      <input type="hidden" name="invitationId" value={invitationId} />
      <SubmitButton size="sm" variant="ghost" pendingLabel="Cancelling…">
        Cancel invite
      </SubmitButton>
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
    </form>
  );
}

export function RemoveMemberAction({ memberId }: { memberId: string }) {
  const [state, formAction] = useActionState(removeTeamMemberAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction}>
      <input type="hidden" name="memberId" value={memberId} />
      <SubmitButton size="sm" variant="ghost" pendingLabel="Removing…">
        Remove
      </SubmitButton>
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
    </form>
  );
}

export function LeaveTeamAction({ teamId }: { teamId: string }) {
  const [state, formAction] = useActionState(leaveTeamAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction}>
      <input type="hidden" name="teamId" value={teamId} />
      <SubmitButton size="sm" variant="danger" pendingLabel="Leaving…">
        Leave team
      </SubmitButton>
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
    </form>
  );
}

export function DeleteTeamAction({ teamId }: { teamId: string }) {
  const [state, formAction] = useActionState(deleteTeamAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  return (
    <form action={formAction}>
      <input type="hidden" name="teamId" value={teamId} />
      <SubmitButton size="sm" variant="danger" pendingLabel="Deleting…">
        Delete team
      </SubmitButton>
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
    </form>
  );
}

export function TransferLeadershipForm({ teamId, members }: { teamId: string; members: TeamMemberInfo[] }) {
  const [state, formAction] = useActionState(transferLeadershipAction, initialActionState);
  const router = useRouter();

  useEffect(() => {
    if (state.ok && state.message) {
      showToast(state.message, "success");
      router.refresh();
    }
  }, [state, router]);

  if (members.length === 0) return null;

  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="teamId" value={teamId} />
      <div className="flex gap-2">
        <Select name="newLeaderId" required className="h-10 text-[12px]" defaultValue="">
          <option value="" disabled>
            Transfer leadership…
          </option>
          {members.map((member) => (
            <option key={member.user_id} value={member.user_id}>
              {member.free_fire_name || member.full_name}
            </option>
          ))}
        </Select>
        <SubmitButton size="sm" variant="secondary" className="shrink-0" pendingLabel="Transferring…">
          Transfer
        </SubmitButton>
      </div>
      {state.message && !state.ok ? <Alert tone="error">{state.message}</Alert> : null}
    </form>
  );
}
