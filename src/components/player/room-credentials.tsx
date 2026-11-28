"use client";

import { useState } from "react";
import { Alert, Button } from "@/components/ui";
import { fetchRoomCredentials } from "@/app/actions/room";

type RoomData = { roomCode: string; roomPassword: string; instructions: string | null };

export function RoomCredentials({ tournamentId }: { tournamentId: string }) {
  const [data, setData] = useState<RoomData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function reveal() {
    setPending(true);
    setError(null);
    try {
      const result = await fetchRoomCredentials(tournamentId);
      if (result.ok && result.roomCode && result.roomPassword) {
        setData({
          roomCode: result.roomCode,
          roomPassword: result.roomPassword,
          instructions: result.instructions ?? null,
        });
      } else {
        setError(result.message ?? "Room credentials are not available yet.");
      }
    } catch {
      setError("Could not load room credentials. Try again.");
    } finally {
      setPending(false);
    }
  }

  if (data) {
    return (
      <div className="space-y-3">
        <CredentialRow label="Room ID" value={data.roomCode} />
        <CredentialRow label="Password" value={data.roomPassword} />
        {data.instructions ? (
          <div className="rounded-lg border border-white/10 bg-black/30 p-3 text-[12px] leading-relaxed text-steel-300">
            {data.instructions}
          </div>
        ) : null}
        <p className="text-[10px] leading-relaxed text-steel-500">
          Do not share these details. Every credential view is logged against your account.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {error ? <Alert tone="warning">{error}</Alert> : null}
      <Button onClick={reveal} disabled={pending} className="w-full">
        {pending ? "Checking access…" : "Reveal room credentials"}
      </Button>
      <p className="text-[10px] leading-relaxed text-steel-500">
        Visible to confirmed participants only. Access is recorded in the audit log.
      </p>
    </div>
  );
}

function CredentialRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/35 px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-steel-500">{label}</p>
        <p className="truncate font-mono text-sm text-white">{value}</p>
      </div>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          } catch {
            setCopied(false);
          }
        }}
        className="shrink-0 rounded-lg border border-white/12 px-2.5 py-1 text-[10px] font-semibold text-steel-300 transition hover:border-white/30 hover:text-white"
      >
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}
