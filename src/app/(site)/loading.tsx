import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div className="container-tmt pt-28 sm:pt-32">
      <Skeleton className="h-3 w-32" />
      <Skeleton className="mt-5 h-12 w-3/4 max-w-xl" />
      <Skeleton className="mt-3 h-4 w-2/3 max-w-lg" />
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="rounded-2xl border border-white/10 bg-ink-850/60 p-3">
            <Skeleton className="aspect-[16/9] w-full rounded-xl" />
            <Skeleton className="mt-4 h-4 w-2/3" />
            <Skeleton className="mt-2 h-3 w-1/2" />
            <Skeleton className="mt-5 h-9 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
