"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export type ToastTone = "success" | "error" | "info";
type ToastItem = { id: number; title: string; tone: ToastTone };

const EVENT = "tmt:toast";

export function showToast(title: string, tone: ToastTone = "success") {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { title, tone } }));
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    let counter = 0;
    function handler(event: Event) {
      const detail = (event as CustomEvent<{ title: string; tone: ToastTone }>).detail;
      if (!detail?.title) return;
      counter += 1;
      const id = Date.now() + counter;
      setItems((prev) => [...prev.slice(-2), { id, title: detail.title, tone: detail.tone ?? "success" }]);
      window.setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== id));
      }, 5000);
    }
    window.addEventListener(EVENT, handler);
    return () => window.removeEventListener(EVENT, handler);
  }, []);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[80] flex flex-col items-center gap-2 px-4 sm:bottom-8 sm:right-8 sm:left-auto sm:items-end">
      {items.map((item) => (
        <div
          key={item.id}
          role="status"
          className={cn(
            "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border px-4 py-3 text-sm shadow-2xl backdrop-blur-xl",
            item.tone === "error"
              ? "border-ember-500/40 bg-ember-950/80 text-ember-100"
              : item.tone === "info"
                ? "border-sky-400/30 bg-[#08121c]/90 text-sky-100"
                : "border-emerald-400/30 bg-[#06140f]/90 text-emerald-100"
          )}
        >
          <span
            className={cn(
              "mt-0.5 inline-block h-2 w-2 shrink-0 rounded-full",
              item.tone === "error" ? "bg-ember-400" : item.tone === "info" ? "bg-sky-400" : "bg-emerald-400"
            )}
          />
          <span className="leading-snug">{item.title}</span>
        </div>
      ))}
    </div>
  );
}
