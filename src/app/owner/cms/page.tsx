import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, asc, desc, eq } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

import { DashboardNav } from "@/components/owner/dashboard-nav";
import { ProfileEditor } from "@/components/owner/cms/profile-editor";
import { ProjectManager } from "@/components/owner/cms/project-manager";
import { RevisionControls } from "@/components/owner/cms/revision-controls";
import { ContentManager } from "@/components/owner/cms/content-manager";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import {
  portfolioProfiles,
  portfolioProjects,
  portfolioRevisions,
  portfolioExperiences,
  portfolioEducations,
  portfolioSkills,
  portfolioSocialLinks,
  portfolioPages,
  portfolioSections
} from "@/lib/db/cms-schema";
import { getPortfolioForWorkspace } from "@/lib/cms/access";

export const metadata: Metadata = {
  title: "Portfolio CMS",
  robots: { index: false, follow: false }
};

export default async function PortfolioCmsPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");

  const portfolio = await getPortfolioForWorkspace(session.workspaceId);

  return (
    <main className="shell min-h-[80vh] py-10 sm:py-14">
      <DashboardNav email={session.email ?? session.login} />
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Portfolio management</p>
          <h1 className="mt-2 text-3xl font-bold tracking-[-.055em] sm:text-4xl">Your portfolio content.</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Manage the information that powers your portfolio. Manual edits remain yours; GitHub and AI suggestions will never silently replace them.</p>
        </div>
        <span className="status-pill">Private workspace</span>
      </div>

      {!portfolio ? (
        <section className="surface-card p-7">
          <h2 className="text-lg font-bold">Portfolio setup is incomplete</h2>
          <p className="mt-2 text-sm leading-6 text-muted">This workspace does not have a portfolio record yet. No CMS content can be saved until the workspace portfolio is initialized.</p>
          <Link href="/owner" className="secondary-button mt-5">Back to overview</Link>
        </section>
      ) : (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-3">
            <article className="surface-card p-4"><p className="text-xs text-muted">Portfolio</p><p className="mt-1 truncate text-sm font-semibold">{portfolio.name}</p></article>
            <article className="surface-card p-4"><p className="text-xs text-muted">Portfolio slug</p><p className="mt-1 truncate text-sm font-semibold">{portfolio.slug ? "/" + portfolio.slug : "Not configured"}</p></article>
            <article className="surface-card p-4"><p className="text-xs text-muted">Content schema</p><p className="mt-1 text-sm font-semibold">Version {portfolio.contentSchemaVersion}</p></article>
          </div>
          <CmsEditors portfolioId={portfolio.id} workspaceId={session.workspaceId} />
        </>
      )}
    </main>
  );
}

async function CmsEditors({ portfolioId, workspaceId }: { portfolioId: string; workspaceId: string }) {
  const db = getDatabase();
  const scope = (table: { portfolioId: AnyPgColumn; workspaceId: AnyPgColumn }) => and(
    eq(table.portfolioId, portfolioId),
    eq(table.workspaceId, workspaceId)
  );
  const [profileRows, projectRows, revisionRows, experiences, educations, skills, socialLinks, pages, sections] = await Promise.all([
    db.select().from(portfolioProfiles).where(scope(portfolioProfiles)).limit(1),
    db.select({
      id: portfolioProjects.id,
      title: portfolioProjects.title,
      slug: portfolioProjects.slug,
      summary: portfolioProjects.summary,
      description: portfolioProjects.description,
      category: portfolioProjects.category,
      status: portfolioProjects.status,
      technologies: portfolioProjects.technologies,
      imageUrl: portfolioProjects.imageUrl,
      demoUrl: portfolioProjects.demoUrl,
      sourceUrl: portfolioProjects.sourceUrl,
      featured: portfolioProjects.featured,
      sortOrder: portfolioProjects.sortOrder
    }).from(portfolioProjects).where(scope(portfolioProjects)).orderBy(asc(portfolioProjects.sortOrder), asc(portfolioProjects.createdAt)),
    db.select({ revisionNumber: portfolioRevisions.revisionNumber })
      .from(portfolioRevisions)
      .where(scope(portfolioRevisions))
      .orderBy(desc(portfolioRevisions.revisionNumber))
      .limit(1),
    db.select().from(portfolioExperiences).where(scope(portfolioExperiences)).orderBy(asc(portfolioExperiences.sortOrder), asc(portfolioExperiences.createdAt)),
    db.select().from(portfolioEducations).where(scope(portfolioEducations)).orderBy(asc(portfolioEducations.sortOrder), asc(portfolioEducations.createdAt)),
    db.select().from(portfolioSkills).where(scope(portfolioSkills)).orderBy(asc(portfolioSkills.sortOrder), asc(portfolioSkills.createdAt)),
    db.select().from(portfolioSocialLinks).where(scope(portfolioSocialLinks)).orderBy(asc(portfolioSocialLinks.sortOrder), asc(portfolioSocialLinks.createdAt)),
    db.select().from(portfolioPages).where(scope(portfolioPages)).orderBy(asc(portfolioPages.sortOrder), asc(portfolioPages.createdAt)),
    db.select().from(portfolioSections).where(scope(portfolioSections)).orderBy(asc(portfolioSections.sortOrder), asc(portfolioSections.createdAt))
  ]);

  const storedProfile = profileRows[0];
  const allowedAvailability = ["open_to_work", "open_to_collaboration", "not_available"];
  const profile = storedProfile ? {
    displayName: storedProfile.displayName,
    headline: storedProfile.headline,
    biography: storedProfile.biography,
    location: storedProfile.location,
    avatarUrl: storedProfile.avatarUrl,
    contactEmail: storedProfile.contactEmail,
    availability: allowedAvailability.includes(storedProfile.availability ?? "")
      ? storedProfile.availability as "open_to_work" | "open_to_collaboration" | "not_available"
      : null
  } : null;

  return (
    <div className="space-y-6">
      <RevisionControls initialRevisionNumber={revisionRows[0]?.revisionNumber ?? 0} />
      <div className="grid items-start gap-6 xl:grid-cols-[.85fr_1.15fr]">
        <ProfileEditor initialProfile={profile} />
        <ProjectManager initialProjects={projectRows} />
      </div>
      <ContentManager
        experiences={experiences}
        educations={educations}
        skills={skills}
        socialLinks={socialLinks}
        pages={pages}
        sections={sections}
      />
    </div>
  );
}
