import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/format";

/* --------------------------------- button -------------------------------- */

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-semibold transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-50";

const BUTTON_VARIANTS = {
  primary:
    "bg-ember-500 text-white shadow-[0_16px_40px_-18px_rgba(245,34,58,0.9)] hover:bg-ember-400 hover:shadow-[0_18px_50px_-16px_rgba(245,34,58,0.85)] active:scale-[0.985]",
  secondary:
    "border border-white/15 bg-white/[0.06] text-white backdrop-blur hover:border-white/30 hover:bg-white/[0.1]",
  ghost: "text-steel-300 hover:bg-white/[0.06] hover:text-white",
  danger: "border border-ember-500/40 bg-ember-500/10 text-ember-200 hover:bg-ember-500/20",
  outline:
    "border border-ember-500/60 text-white hover:bg-ember-500 hover:border-ember-500",
} as const;

const BUTTON_SIZES = {
  sm: "h-9 px-4 text-[13px]",
  md: "h-11 px-6 text-sm",
  lg: "h-13 px-8 text-[15px]",
} as const;

export type ButtonVariant = keyof typeof BUTTON_VARIANTS;
export type ButtonSize = keyof typeof BUTTON_SIZES;

export function buttonClass(
  variant: ButtonVariant = "primary",
  size: ButtonSize = "md",
  className?: string
): string {
  return cn(BUTTON_BASE, BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className);
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}

/* ---------------------------------- badge -------------------------------- */

const TONES: Record<Tone, string> = {
  neutral: "border-white/15 bg-white/[0.06] text-steel-300",
  success: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  warning: "border-amber-400/30 bg-amber-400/10 text-amber-300",
  danger: "border-ember-500/40 bg-ember-500/10 text-ember-300",
  info: "border-sky-400/30 bg-sky-400/10 text-sky-300",
  live: "border-ember-400/50 bg-ember-500/15 text-ember-300",
};

export function Badge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em]",
        TONES[tone],
        className
      )}
    >
      {tone === "live" ? (
        <span className="relative flex h-1.5 w-1.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ember-400 opacity-75" />
          <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-ember-400" />
        </span>
      ) : null}
      {children}
    </span>
  );
}

/* ---------------------------------- form --------------------------------- */

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label className="field-label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-[12px] font-medium text-ember-300" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[12px] text-steel-500">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, invalid, ...props }: ComponentProps<"input"> & { invalid?: boolean }) {
  return <input className={cn("input-base", invalid && "border-ember-500/70", className)} {...props} />;
}

export function Textarea({
  className,
  invalid,
  ...props
}: ComponentProps<"textarea"> & { invalid?: boolean }) {
  return <textarea className={cn("input-base min-h-28 resize-y", invalid && "border-ember-500/70", className)} {...props} />;
}

export function Select({
  className,
  invalid,
  children,
  ...props
}: ComponentProps<"select"> & { invalid?: boolean }) {
  return (
    <select
      className={cn("input-base appearance-none bg-[#0b0b0e] pr-10", invalid && "border-ember-500/70", className)}
      {...props}
    >
      {children}
    </select>
  );
}

export function Checkbox({ label, ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 text-sm text-steel-300">
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 shrink-0 rounded border border-white/25 bg-black/50 accent-ember-500"
        {...props}
      />
      <span className="leading-snug">{label}</span>
    </label>
  );
}

/* -------------------------------- feedback ------------------------------- */

export function Alert({
  tone = "info",
  children,
  className,
}: {
  tone?: "info" | "success" | "error" | "warning";
  children: ReactNode;
  className?: string;
}) {
  const styles = {
    info: "border-sky-400/25 bg-sky-400/[0.07] text-sky-200",
    success: "border-emerald-400/25 bg-emerald-400/[0.07] text-emerald-200",
    error: "border-ember-500/35 bg-ember-500/[0.08] text-ember-200",
    warning: "border-amber-400/25 bg-amber-400/[0.07] text-amber-200",
  } as const;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("rounded-xl border px-4 py-3 text-sm leading-relaxed", styles[tone], className)}
    >
      {children}
    </div>
  );
}

/* --------------------------------- layout -------------------------------- */

export function SectionHeading({
  eyebrow,
  title,
  description,
  action,
  className,
}: {
  eyebrow?: string;
  title: ReactNode;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-5", className)}>
      <div className="max-w-2xl">
        {eyebrow ? <p className="eyebrow mb-3">{eyebrow}</p> : null}
        <h2 className="text-3xl font-semibold leading-[1.05] text-white sm:text-4xl lg:text-[44px]">
          {title}
        </h2>
        {description ? <p className="mt-3 text-[15px] leading-relaxed text-steel-400">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="panel relative overflow-hidden p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-steel-500">{label}</p>
        {icon ? <span className="text-ember-400">{icon}</span> : null}
      </div>
      <p className="mt-3 font-display text-3xl font-semibold text-white">{value}</p>
      {hint ? <p className="mt-1 text-[12px] text-steel-500">{hint}</p> : null}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/12 bg-white/[0.02] px-6 py-14 text-center">
      {icon ? <div className="mb-4 text-ember-400/80">{icon}</div> : null}
      <p className="font-display text-lg font-semibold text-white">{title}</p>
      {description ? <p className="mt-2 max-w-md text-sm text-steel-400">{description}</p> : null}
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton", className)} />;
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-px w-full bg-gradient-to-r from-transparent via-white/12 to-transparent", className)} />;
}

export function StatusDot({ active }: { active: boolean }) {
  return (
    <span
      className={cn(
        "inline-block h-1.5 w-1.5 rounded-full",
        active ? "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]" : "bg-steel-500"
      )}
    />
  );
}
