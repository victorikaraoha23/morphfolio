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

export default async function SignInPage() {
  const session = await getOwnerSession();
  if (session) redirect("/owner");

  return (
    <main className="shell flex min-h-[85vh] items-center justify-center py-16">
      <section className="surface-card w-full max-w-md p-7 sm:p-10">
        <Link href="/" className="nav-link inline-flex items-center gap-2"><ArrowLeft size={15} /> Back to portfolio</Link>
        <p className="eyebrow mt-9">Private workspace</p>
        <h1 className="mt-3 text-3xl font-bold tracking-[-.055em]">Welcome back.</h1>
        <p className="mt-3 text-sm leading-7 text-muted">Enter the configured owner email to access your portfolio dashboard.</p>
        <EmailSignInForm />
        <p className="mt-7 border-t border-line pt-5 text-center text-xs text-muted">MorphFolio Owner Workspace</p>
      </section>
    </main>
  );
}
