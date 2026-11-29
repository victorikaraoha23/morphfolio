import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, MailCheck } from "lucide-react";
import { VerifyEmailLink } from "@/components/auth/verify-email-link";

export const metadata: Metadata = { title: "Confirm sign in", robots: { index: false, follow: false } };

export default async function VerifySignInPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (!token || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) redirect("/sign-in?error=invalid-link");
  return <main className="shell flex min-h-[85vh] items-center justify-center py-16">
    <section className="surface-card w-full max-w-md p-7 sm:p-10">
      <Link href="/" className="nav-link inline-flex items-center gap-2"><ArrowLeft size={15} /> Back to portfolio</Link>
      <div className="mt-9 flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand"><MailCheck size={23} /></div>
      <p className="eyebrow mt-6">Email verified</p>
      <h1 className="mt-3 text-3xl font-bold tracking-[-.055em]">Confirm it’s you.</h1>
      <p className="mt-3 text-sm leading-7 text-muted">Continue to your private MorphFolio owner dashboard. This secure link can only be used once.</p>
      <VerifyEmailLink token={token} />
    </section>
  </main>;
}
