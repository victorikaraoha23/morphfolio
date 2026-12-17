import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { DashboardNav } from "@/components/owner/dashboard-nav";
import { RepositoryManager } from "@/components/owner/repository-manager";
import { getOwnerSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Repository workspace", robots: { index: false, follow: false }
};

export default async function OwnerRepositoriesPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");
  return <>
    <SiteHeader />
    <main id="main-content" tabIndex={-1} className="shell min-h-[75vh] py-14 sm:py-20">
      <div className="mx-auto max-w-5xl">
        <DashboardNav email={session.email ?? session.login} />
        <p className="eyebrow">Private owner workspace</p>
        <h1 className="mt-4 text-4xl font-bold tracking-[-.055em] sm:text-5xl">Repository inventory</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">
          Review repositories available to MorphFolio, control which may enter future automated processing,
          and inspect inventory synchronization.
        </p>
        <div className="mb-6 flex flex-wrap gap-3"><Link href="/owner/drafts" className="secondary-button">Review pending project drafts</Link><Link href="/owner/migrate" className="secondary-button">Migrate curated projects</Link></div>
        <RepositoryManager ownerLogin={session.login} />
      </div>
    </main>
  </>;
}
