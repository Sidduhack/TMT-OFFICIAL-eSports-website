"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 text-center">
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-ember-900/20 via-ink-950 to-ink-950" />
      <p className="eyebrow">Something broke</p>
      <h1 className="mt-3 font-display text-3xl font-bold text-white">We dropped the connection</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-steel-400">
        An unexpected error occurred while loading this page. Try again — if it persists, contact the
        TMT support team.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={reset} className={buttonClass("primary", "md")}>
          Try again
        </button>
        <Link href="/" className={buttonClass("secondary", "md")}>
          Back to home
        </Link>
      </div>
    </div>
  );
}
