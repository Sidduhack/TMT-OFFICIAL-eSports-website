import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { SetupForm } from "@/components/auth/setup-form";
import { hasAnyUser } from "@/app/actions/setup";
import { getEnv } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Initial setup", robots: { index: false, follow: false } };

export default async function SetupPage() {
  const anyUser = await hasAnyUser();
  if (anyUser) redirect("/login");

  const env = await getEnv();
  const requiresToken = Boolean(env.SETUP_TOKEN);

  return (
    <AuthShell
      eyebrow="First-run setup"
      title="Create the Super Admin"
      subtitle="This one-time wizard is available only while the database has no accounts. It creates the first administrator, then locks itself permanently."
      footer={
        <p className="text-[12px] leading-relaxed text-steel-500">
          {requiresToken
            ? "A setup token is required on this deployment. It is stored as the SETUP_TOKEN secret."
            : "Set the SETUP_TOKEN secret before exposing this deployment publicly, or complete setup immediately after deploying."}
        </p>
      }
    >
      <SetupForm requiresToken={requiresToken} />
    </AuthShell>
  );
}
