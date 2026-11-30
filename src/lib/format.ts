import type { GameMode, PaymentStatus, RegistrationStatus, TournamentStatus } from "./types";

export function formatINR(amount: number | null | undefined): string {
  const value = Number(amount ?? 0);
  return `₹${value.toLocaleString("en-IN")}`;
}

export function formatCompactINR(amount: number | null | undefined): string {
  const value = Number(amount ?? 0);
  if (value >= 100000) return `₹${(value / 100000).toFixed(value % 100000 === 0 ? 0 : 1)}L`;
  if (value >= 1000) return `₹${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}K`;
  return `₹${value}`;
}

const DATE_FORMAT = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});

const DATETIME_FORMAT = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Asia/Kolkata",
});

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value.length === 10 ? `${value}T00:00:00+05:30` : value);
  if (Number.isNaN(date.getTime())) return "—";
  return DATE_FORMAT.format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return DATETIME_FORMAT.format(date);
}

export function formatMatchTime(time: string | null | undefined): string {
  if (!time) return "—";
  const [hourRaw, minute] = time.split(":");
  const hour = Number.parseInt(hourRaw, 10);
  if (!Number.isFinite(hour)) return time;
  const suffix = hour >= 12 ? "PM" : "AM";
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display}:${minute ?? "00"} ${suffix} IST`;
}

export function relativeTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value).getTime();
  if (Number.isNaN(date)) return "—";
  const diff = date - Date.now();
  const abs = Math.abs(diff);
  const units: Array<[number, string]> = [
    [1000 * 60 * 60 * 24, "day"],
    [1000 * 60 * 60, "hour"],
    [1000 * 60, "minute"],
  ];
  for (const [ms, label] of units) {
    if (abs >= ms) {
      const amount = Math.round(abs / ms);
      return diff > 0 ? `in ${amount} ${label}${amount === 1 ? "" : "s"}` : `${amount} ${label}${amount === 1 ? "" : "s"} ago`;
    }
  }
  return diff > 0 ? "in a moment" : "just now";
}

export function modeLabel(mode: GameMode | string): string {
  const map: Record<string, string> = { solo: "Solo", duo: "Duo", squad: "Squad" };
  return map[mode] ?? mode;
}

export function teamSizeFor(mode: GameMode): number {
  return mode === "solo" ? 1 : mode === "duo" ? 2 : 4;
}

export type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "live";

export const tournamentStatusMeta: Record<TournamentStatus, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  upcoming: { label: "Upcoming", tone: "info" },
  registration_open: { label: "Registration Open", tone: "success" },
  full: { label: "Slots Full", tone: "warning" },
  live: { label: "Live Now", tone: "live" },
  completed: { label: "Completed", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "danger" },
};

export const registrationStatusMeta: Record<RegistrationStatus, { label: string; tone: Tone }> = {
  pending_payment: { label: "Payment Pending", tone: "warning" },
  under_review: { label: "Awaiting Approval", tone: "info" },
  confirmed: { label: "Confirmed", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

export const paymentStatusMeta: Record<PaymentStatus, { label: string; tone: Tone }> = {
  pending: { label: "Pending", tone: "warning" },
  under_review: { label: "Under Review", tone: "info" },
  approved: { label: "Approved", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
  refunded: { label: "Refunded", tone: "neutral" },
};

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function availableSlots(tournament: {
  max_slots: number;
  confirmed_count?: number;
  pending_count?: number;
}): number {
  const taken = (tournament.confirmed_count ?? 0) + (tournament.pending_count ?? 0);
  return Math.max(0, tournament.max_slots - taken);
}

export function isRegistrationOpen(tournament: {
  status: TournamentStatus;
  registration_deadline: string;
  max_slots: number;
  confirmed_count?: number;
  pending_count?: number;
}): boolean {
  if (tournament.status !== "registration_open" && tournament.status !== "upcoming") return false;
  if (new Date(tournament.registration_deadline).getTime() < Date.now()) return false;
  return availableSlots(tournament) > 0;
}
