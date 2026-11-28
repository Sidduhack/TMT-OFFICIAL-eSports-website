import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/components/auth/register-form";
import { getSessionUser } from "@/lib/auth";
import { hasAnyUser } from "@/app/actions/setup";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Create player account" };

export default async function RegisterPage() {
  const user = await getSessionUser();
  if (user) redirect("/dashboard");

  const anyUser = await hasAnyUser();
  if (!anyUser) redirect("/setup");

  return (
    <AuthShell
      eyebrow="Join TMT OFFICIAL"
      title="Create your player account"
      subtitle="One account for every TMT tournament. Your Free Fire UID is verified against your in-game profile."
      footer={
        <p>
          Already registered?{" "}
          <Link href="/login" className="font-medium text-ember-300 hover:text-ember-200">
            Sign in
          </Link>
        </p>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
