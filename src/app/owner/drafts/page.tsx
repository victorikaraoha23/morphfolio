import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/site-header";
import { DashboardNav } from "@/components/owner/dashboard-nav";
import { DraftReview } from "@/components/owner/draft-review";
import { getOwnerSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Pending project drafts", robots: { index: false, follow: false } };

export default async function OwnerDraftsPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");
  return <>
    <SiteHeader />
    <main id="main-content" tabIndex={-1} className="shell min-h-[75vh] py-14 sm:py-20">
      <div className="mx-auto max-w-5xl">
        <DashboardNav email={session.email ?? session.login} />
        <p className="eyebrow">Private owner workspace</p>
        <h1 className="mt-4 text-4xl font-bold tracking-[-.055em] sm:text-5xl">Project review</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">Inspect AI-generated project profiles and their source evidence. New projects stay private until you approve publication.</p>
        <DraftReview />
      </div>
    </main>
  </>;
}
