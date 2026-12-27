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
    <main className="auth-page">
      <div className="auth-layout">
        <section className="auth-story" aria-label="MorphFolio introduction">
          <Link href="/" className="auth-brand"><span className="auth-brand-mark">m<i /></span><span>MorphFolio<small>THE PORTFOLIO ATELIER</small></span></Link>
          <div className="auth-story-copy">
            <p className="auth-story-kicker">A DIFFERENT KIND OF PORTFOLIO BUILDER</p>
            <h1>Your work deserves its own point of view.</h1>
            <p>Start with a brief. Shape an original website with AI. Keep every draft private until it is ready to meet the world.</p>
          </div>
          <div className="auth-story-footer"><span>01 — 03</span><span>BRIEF <i /> DESIGN <i /> PUBLISH</span></div>
          <div className="auth-story-orbit auth-orbit-one" aria-hidden="true" /><div className="auth-story-orbit auth-orbit-two" aria-hidden="true" />
        </section>
        <section className="auth-card">
          <Link href="/" className="auth-back"><ArrowLeft size={14} /> Back to MorphFolio</Link>
          <div className="auth-card-content">
            <div className="auth-github-mark"><Github size={20} aria-hidden="true" /></div>
            <p className="eyebrow mt-7">Private workspace</p>
            <h2 className="mt-2 text-3xl font-bold tracking-[-.055em]">Welcome back.</h2>
            <p className="mt-3 text-sm leading-7 text-muted">Sign in with the GitHub account authorized for this private workspace. Your portfolio and unpublished designs remain private.</p>
            <a href="/api/auth/github" className="primary-button mt-8 flex w-full items-center justify-center gap-3"><Github size={18} aria-hidden="true" />Continue with GitHub</a>
            {errorMessage ? <p role="alert" className="notice-error mt-5">{errorMessage}</p> : null}
            <p className="mt-7 flex items-start gap-2 border-t border-line pt-5 text-xs leading-6 text-muted"><ShieldCheck size={15} className="mt-1 shrink-0" aria-hidden="true" />Only the authorized owner account can access this workspace. Connecting GitHub for project context is separate from signing in.</p>
          </div>
          <nav aria-label="Legal information" className="auth-legal"><Link href="/privacy" className="hover:text-brand">Privacy</Link><Link href="/terms" className="hover:text-brand">Terms</Link></nav>
        </section>
      </div>
    </main>
  );
}
