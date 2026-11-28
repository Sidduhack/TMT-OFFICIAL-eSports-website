import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth/auth-shell";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";
import { Alert } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return (
    <AuthShell
      eyebrow="Account recovery"
      title="Choose a new password"
      subtitle="Your new password must be at least 8 characters. All other sessions are signed out."
      footer={
        <p>
          Need a new link?{" "}
          <Link href="/forgot-password" className="font-medium text-ember-300 hover:text-ember-200">
            Request another
          </Link>
        </p>
      }
    >
      {token ? (
        <ResetPasswordForm token={token} />
      ) : (
        <div className="space-y-4">
          <Alert tone="error">This reset link is missing its token.</Alert>
          <Link href="/forgot-password" className="text-sm font-semibold text-ember-300 hover:text-ember-200">
            Request a new reset link →
          </Link>
        </div>
      )}
    </AuthShell>
  );
}
