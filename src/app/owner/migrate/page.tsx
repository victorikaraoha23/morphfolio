import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { DashboardNav } from "@/components/owner/dashboard-nav";
import { CuratedMigration } from "@/components/owner/curated-migration";
import { getOwnerSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Migrate curated projects", robots: { index: false, follow: false } };

export default async function CuratedMigrationPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");
  return <>
    <SiteHeader />
    <main id="main-content" tabIndex={-1} className="shell min-h-[75vh] py-14 sm:py-20">
      <div className="mx-auto max-w-5xl">
        <DashboardNav email={session.email ?? session.login} />
        <p className="eyebrow">Private owner workspace</p>
        <h1 className="mt-4 text-4xl font-bold tracking-[-.055em] sm:text-5xl">Migrate curated projects</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">
          Match the six existing portfolio entries to their immutable GitHub repository IDs and publish
          their owner-authored content in Neon. Each migration is an explicit owner approval; repositories
          must be present, public, accessible, and included in the inventory.
        </p>
        <div className="mt-5"><Link href="/owner/repositories" className="secondary-button">Back to repository inventory</Link></div>
        <CuratedMigration />
      </div>
    </main>
  </>;
}
