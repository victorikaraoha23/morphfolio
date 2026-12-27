import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, eq } from "drizzle-orm";
import { ProfileEditor } from "@/components/owner/cms/profile-editor";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { portfolioProfiles } from "@/lib/db/cms-schema";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
export const metadata: Metadata = { title: "Profile", robots: { index: false, follow: false } };
export default async function OwnerProfilePage() {
  const session = await getOwnerSession();
  if (!session?.workspaceId) redirect("/sign-in");
  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) redirect("/owner");
  const db = getDatabase();
  const [stored] = await db.select().from(portfolioProfiles).where(and(eq(portfolioProfiles.portfolioId, portfolio.id), eq(portfolioProfiles.workspaceId, session.workspaceId))).limit(1);
  const profile = stored ? { displayName: stored.displayName, headline: stored.headline, biography: stored.biography, location: stored.location, avatarUrl: stored.avatarUrl, contactEmail: stored.contactEmail, availability: ["open_to_work", "open_to_collaboration", "not_available"].includes(stored.availability ?? "") ? stored.availability as "open_to_work" | "open_to_collaboration" | "not_available" : null } : null;
  return <main id="main-content" className="shell min-h-[80vh] py-10 sm:py-14"><div className="mb-7 flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">PERSONALIZE YOUR WEBSITE</p><h1 className="mt-2 text-3xl font-bold tracking-[-.055em] sm:text-4xl">Your profile</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Add the details you want your portfolio to show. This is optional, and you can change it at any time.</p></div><Link href="/owner/cms" className="secondary-button">Back to Studio</Link></div><div className="mx-auto max-w-3xl"><ProfileEditor key={String(stored?.updatedAt ?? "empty-profile")} initialProfile={profile} /></div></main>;
}
