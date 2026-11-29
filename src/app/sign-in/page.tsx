import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { EmailSignInForm } from "@/components/auth/email-sign-in-form";
import { getOwnerSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Owner sign in",
  referrer: "no-referrer",
  robots: { index: false, follow: false }
};

export default async function SignInPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const session = await getOwnerSession();
  if (session) redirect("/owner");
  const { error } = await searchParams;
  const messages: Record<string, string> = {
    "invalid-link": "That sign-in link is not valid.",
    "expired-link": "That sign-in link has expired or has already been used. Request a new one.",
    "not-configured": "Owner sign-in is not fully configured. Contact the site administrator.",
    "verification-failed": "We could not verify that link. Please request another one.",
    "legacy-oauth-disabled": "Owner sign-in now uses your email address. Enter it below to continue."
  };
  return (
    <main className="shell flex min-h-[85vh] items-center justify-center py-16">
      <section className="surface-card w-full max-w-md p-7 sm:p-10">
        <Link href="/" className="nav-link inline-flex items-center gap-2"><ArrowLeft size={15} /> Back to portfolio</Link>
        <p className="eyebrow mt-9">Private workspace</p>
        <h1 className="mt-3 text-3xl font-bold tracking-[-.055em]">Welcome back.</h1>
        <p className="mt-3 text-sm leading-7 text-muted">Sign in to manage your portfolio, GitHub connection, project reviews, and automation activity.</p>
        {error && messages[error] ? <p className="notice-error" role="alert">{messages[error]}</p> : null}
        <EmailSignInForm />
        <p className="mt-7 border-t border-line pt-5 text-center text-xs text-muted">MorphFolio Owner Workspace</p>
      </section>
    </main>
  );
}
