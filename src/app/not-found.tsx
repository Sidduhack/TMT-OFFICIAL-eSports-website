import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { Logo } from "@/components/site/logo";

export default function NotFound() {
  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 text-center">
      <div className="absolute inset-0 -z-10 bg-gradient-to-b from-ember-900/20 via-ink-950 to-ink-950" />
      <div className="absolute inset-0 -z-10 grid-lines opacity-30" />
      <Logo />
      <p className="mt-12 font-display text-[92px] font-extrabold leading-none tracking-tight text-white/10 sm:text-[140px]">
        404
      </p>
      <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">This lobby does not exist</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-steel-400">
        The page you were looking for has rotated out. Head back to the bracket and find your next match.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/" className={buttonClass("primary", "md")}>
          Back to home
        </Link>
        <Link href="/matches" className={buttonClass("secondary", "md")}>
          Browse tournaments
        </Link>
      </div>
    </div>
  );
}
