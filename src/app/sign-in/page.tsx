import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Github, ShieldCheck } from "lucide-react";
import { getOwnerSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Owner sign in",
  referrer: "no-referrer",
  robots: { index: false, follow: false }
};

const authErrors: Record<string, string> = {
  "oauth-not-configured": "GitHub authentication is not configured. Check the OAuth application credentials and callback URL.",
  "github-auth-cancelled": "GitHub sign-in was cancelled.",
  "github-auth-invalid-state": "The sign-in session expired or could not be verified. Please try again.",
  "github-account-not-authorized": "This GitHub account is not authorized for the owner workspace.",
  "github-auth-failed": "GitHub sign-in could not be completed. Please try again.",
  workspace: "Your workspace could not be loaded. Try signing in again; if the problem continues, contact support."
};

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const session = await getOwnerSession();
  if (session) redirect("/owner/cms");
  const params = await searchParams;
  const errorMessage = params.error ? authErrors[params.error] : undefined;

  return (
    <main className="shell flex min-h-[85vh] items-center justify-center py-16">
      <section className="surface-card w-full max-w-md p-7 sm:p-10">
        <Link href="/" className="nav-link inline-flex items-center gap-2"><ArrowLeft size={15} /> Back to MorphFolio</Link>
        <p className="eyebrow mt-9">Private workspace</p>
        <h1 className="mt-3 text-3xl font-bold tracking-[-.055em]">Welcome back.</h1>
        <p className="mt-3 text-sm leading-7 text-muted">Sign in with the GitHub account authorized for this private workspace. Your portfolio and unpublished designs remain private.</p>
        <a href="/api/auth/github" className="primary-button mt-8 flex w-full items-center justify-center gap-3">
          <Github size={18} aria-hidden="true" />
          Continue with GitHub
        </a>
        {errorMessage ? <p role="alert" className="notice-error mt-5">{errorMessage}</p> : null}
        <p className="mt-7 flex items-start gap-2 border-t border-line pt-5 text-xs leading-6 text-muted">
          <ShieldCheck size={15} className="mt-1 shrink-0" aria-hidden="true" />
          Only the authorized owner account can access this workspace. Connecting GitHub for project context is separate from signing in.
        </p>
        <nav aria-label="Legal information" className="mt-6 flex items-center justify-center gap-5 text-xs text-muted">
          <Link href="/privacy" className="hover:text-brand">Privacy</Link>
          <Link href="/terms" className="hover:text-brand">Terms</Link>
        </nav>
      </section>
    </main>
  );
}
