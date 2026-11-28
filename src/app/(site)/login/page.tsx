import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getSessionUser();
  if (user) redirect("/dashboard");

  const { next } = await searchParams;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : undefined;

  return (
    <AuthShell
      eyebrow="Player access"
      title="Welcome back to the arena"
      subtitle="Sign in to manage your slots, teams, payments and match rooms."
      footer={
        <p>
          New to TMT?{" "}
          <Link href="/register" className="font-medium text-ember-300 hover:text-ember-200">
            Create a player account
          </Link>
        </p>
      }
    >
      <LoginForm next={safeNext} />
    </AuthShell>
  );
}
