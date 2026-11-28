import type { Metadata } from "next";
import Link from "next/link";
import { Badge, EmptyState } from "@/components/ui";
import { PaymentReview } from "@/components/admin/forms";
import { requireRole } from "@/lib/auth";
import { rolesWith } from "@/lib/rbac";
import { listPayments } from "@/lib/admin-queries";
import { formatDateTime, formatINR, paymentStatusMeta, registrationStatusMeta } from "@/lib/format";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Payments admin" };

const FILTERS = [
  { value: "under_review", label: "Awaiting review" },
  { value: "all", label: "All" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "refunded", label: "Refunded" },
];

export default async function AdminPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const staff = await requireRole(rolesWith("manage_payments"));
  const { status } = await searchParams;
  const active = FILTERS.some((filter) => filter.value === status) ? status! : "under_review";
  const payments = await listPayments(active, 100);
  const pendingTotal = payments.filter((payment) => payment.status === "under_review");

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Finance</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-white">Payment verification</h1>
        <p className="mt-1 max-w-2xl text-sm text-steel-400">
          Every entry is verified manually. Approving a payment confirms the registration and assigns the
          next slot. No funds move automatically.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((filter) => (
          <Link
            key={filter.value}
            href={`/admin/payments?status=${filter.value}`}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-[12px] font-medium transition",
              active === filter.value
                ? "bg-ember-500 text-white"
                : "border border-white/10 text-steel-300 hover:border-white/25 hover:text-white"
            )}
          >
            {filter.label}
          </Link>
        ))}
        {active === "under_review" ? (
          <span className="ml-auto text-[11px] text-steel-500">{pendingTotal.length} in queue</span>
        ) : null}
      </div>

      {payments.length === 0 ? (
        <EmptyState
          title="Nothing in this queue"
          description="Payment proofs submitted by players appear here with their transaction reference and screenshot."
        />
      ) : (
        <div className="space-y-3">
          {payments.map((payment) => (
            <article key={payment.id} className="panel p-4 sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={paymentStatusMeta[payment.status].tone}>
                      {paymentStatusMeta[payment.status].label}
                    </Badge>
                    <Badge tone="neutral">{payment.method.replace(/_/g, " ")}</Badge>
                    <Badge tone={registrationStatusMeta[payment.registration_status as keyof typeof registrationStatusMeta]?.tone ?? "neutral"}>
                      Registration: {payment.registration_status.replace(/_/g, " ")}
                    </Badge>
                  </div>
                  <p className="mt-2 font-display text-base font-semibold text-white">
                    {payment.player_name} · {formatINR(payment.amount)}
                  </p>
                  <p className="text-[12px] text-steel-400">
                    <Link href={`/matches/${payment.tournament_slug}`} className="hover:text-ember-300" target="_blank">
                      {payment.tournament_title} ↗
                    </Link>
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-steel-300">Ref: {payment.reference}</p>
                  <p className="mt-0.5 text-[10px] text-steel-600">
                    Submitted {formatDateTime(payment.created_at)} · {payment.player_email}
                    {payment.reviewer_name ? ` · Reviewed by ${payment.reviewer_name}` : ""}
                  </p>
                  {payment.admin_note ? (
                    <p className="mt-2 rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-[11px] text-steel-300">
                      Note: {payment.admin_note}
                    </p>
                  ) : null}
                </div>

                {payment.screenshot_url ? (
                  <a
                    href={payment.screenshot_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group relative block h-28 w-40 shrink-0 overflow-hidden rounded-xl border border-white/10"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={payment.screenshot_url}
                      alt="Payment proof"
                      className="h-full w-full object-cover opacity-80 transition group-hover:opacity-100"
                    />
                    <span className="absolute inset-x-0 bottom-0 bg-black/70 py-1 text-center text-[9px] uppercase tracking-[0.16em] text-white">
                      Open proof
                    </span>
                  </a>
                ) : (
                  <span className="rounded-lg border border-dashed border-white/15 px-4 py-6 text-[11px] text-steel-500">
                    No screenshot
                  </span>
                )}
              </div>

              {["pending", "under_review"].includes(payment.status) ? (
                <div className="mt-4 border-t border-white/[0.07] pt-3">
                  <PaymentReview paymentId={payment.id} />
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-steel-600">
        Reviewer: {staff.fullName}. Payment decisions are audited. Approved amounts total{" "}
        {formatINR(payments.filter((payment) => payment.status === "approved").reduce((sum, payment) => sum + payment.amount, 0))}{" "}
        on this page.
      </p>
    </div>
  );
}
