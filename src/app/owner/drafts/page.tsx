import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { DraftReview } from "@/components/owner/draft-review";
import { getOwnerSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Pending project drafts", robots: { index: false, follow: false } };

export default async function OwnerDraftsPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");
  return <>
    <main id="main-content" tabIndex={-1} className="shell min-h-[75vh] py-10 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
          <Link href="/owner/repositories" className="text-xs font-semibold text-muted hover:text-foreground">← Back to projects</Link>
          <span className="status-pill">Review before adding</span>
        </div>
        <p className="eyebrow">Review before adding</p>
        <h1 className="mt-2 text-3xl font-bold tracking-[-.055em] sm:text-4xl">Project descriptions</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-muted">Check each imported description, correct anything inaccurate, and approve only the projects you want to show. Nothing goes public until you publish your website.</p>
        <DraftReview />
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <span className="text-xs text-muted">Approved projects become available in Studio. You can keep refining your website there.</span>
          <Link href="/owner/cms" className="primary-button">Return to Studio →</Link>
        </div>
      </div>
    </main>
  </>;
}
