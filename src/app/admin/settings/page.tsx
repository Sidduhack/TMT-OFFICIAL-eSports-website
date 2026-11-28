import type { Metadata } from "next";
import { Alert } from "@/components/ui";
import { SettingsForm } from "@/components/admin/forms";
import { requireRole } from "@/lib/auth";
import { rolesWith } from "@/lib/rbac";
import { getSettings } from "@/lib/settings";
import { getEnv } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings admin" };

export default async function AdminSettingsPage() {
  const user = await requireRole(rolesWith("manage_settings"));
  const settings = await getSettings();
  const env = await getEnv();

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">Configuration</p>
        <h1 className="mt-2 font-display text-3xl font-bold text-white">Platform settings</h1>
        <p className="mt-1 text-sm text-steel-400">
          Payment details, support contacts and registration controls. Changes take effect immediately.
        </p>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr] xl:items-start">
        <section className="panel p-5">
          <SettingsForm settings={settings} />
        </section>

        <div className="space-y-4">
          <section className="panel p-5">
            <h2 className="font-display text-base font-semibold text-white">Deployment environment</h2>
            <dl className="mt-3 space-y-2 text-[12px]">
              {[
                { label: "Signed in as", value: `${user.fullName} (${user.role.replace(/_/g, " ")})` },
                { label: "Database binding", value: env.DB ? "D1 connected" : "Missing" },
                { label: "File storage binding", value: env.FILES ? "R2 connected" : "Missing" },
                { label: "Setup token", value: env.SETUP_TOKEN ? "Configured" : "Not set" },
                { label: "Email provider", value: env.RESEND_API_KEY ? "Configured" : "Not configured" },
                { label: "APP_URL", value: env.APP_URL ?? "Derived from request" },
              ].map((row) => (
                <div key={row.label} className="flex justify-between gap-3">
                  <dt className="text-steel-500">{row.label}</dt>
                  <dd className="text-right text-white">{row.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <Alert tone="info">
            Secrets live only in the deployment environment (Sites → Secrets or `.env` locally). Never paste
            keys into settings fields — they are stored in the database and readable by admins.
          </Alert>

          <section className="panel p-5">
            <h2 className="font-display text-base font-semibold text-white">Payment gateway</h2>
            <p className="mt-2 text-[12px] leading-relaxed text-steel-400">
              The platform runs manual UPI verification and never pretends a payment succeeded. PhonePe
              Payment Gateway credentials can be added to the deployment environment, but automatic checkout
              stays disabled until merchant onboarding and signature verification are approved.
            </p>
            <p className="mt-3 text-[11px] text-steel-600">
              Integration point: <span className="font-mono">src/lib/payments/gateway.ts</span>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
