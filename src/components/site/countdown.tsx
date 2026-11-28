"use client";

import { useEffect, useState } from "react";

function diff(target: number) {
  const total = Math.max(0, target - Date.now());
  return {
    total,
    days: Math.floor(total / 86_400_000),
    hours: Math.floor((total % 86_400_000) / 3_600_000),
    minutes: Math.floor((total % 3_600_000) / 60_000),
    seconds: Math.floor((total % 60_000) / 1000),
  };
}

export function Countdown({
  target,
  compact = false,
  label,
}: {
  target: string;
  compact?: boolean;
  label?: string;
}) {
  const targetMs = new Date(target).getTime();
  const [state, setState] = useState(() => diff(targetMs));

  useEffect(() => {
    const timer = window.setInterval(() => setState(diff(targetMs)), 1000);
    return () => window.clearInterval(timer);
  }, [targetMs]);

  if (Number.isNaN(targetMs)) return null;

  if (state.total <= 0) {
    return <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-ember-400">Locked</p>;
  }

  if (compact) {
    return (
      <span className="font-mono text-[12px] tabular-nums text-steel-300">
        {state.days > 0 ? `${state.days}d ` : ""}
        {String(state.hours).padStart(2, "0")}:{String(state.minutes).padStart(2, "0")}:
        {String(state.seconds).padStart(2, "0")}
      </span>
    );
  }

  const cells = [
    { value: state.days, unit: "Days" },
    { value: state.hours, unit: "Hrs" },
    { value: state.minutes, unit: "Min" },
    { value: state.seconds, unit: "Sec" },
  ];

  return (
    <div>
      {label ? <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-steel-500">{label}</p> : null}
      <div className="flex gap-2">
        {cells.map((cell) => (
          <div key={cell.unit} className="min-w-14 rounded-xl border border-white/10 bg-black/40 px-2 py-2 text-center">
            <p className="font-display text-xl font-semibold tabular-nums text-white">
              {String(cell.value).padStart(2, "0")}
            </p>
            <p className="text-[9px] uppercase tracking-[0.16em] text-steel-500">{cell.unit}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
