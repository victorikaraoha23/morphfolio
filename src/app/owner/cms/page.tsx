import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { sql } from "drizzle-orm";

import { ProfileEditor } from "@/components/owner/cms/profile-editor";
import { ProjectManager } from "@/components/owner/cms/project-manager";
import { RevisionControls } from "@/components/owner/cms/revision-controls";
import { ContentManager } from "@/components/owner/cms/content-manager";
import { PortfolioStudio } from "@/components/owner/cms/portfolio-studio";
import { SiteLanguage } from "@/components/owner/cms/site-language";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import {
  portfolioProfiles
} from "@/lib/db/cms-schema";
import { getPortfolioForWorkspace } from "@/lib/cms/access";

export const metadata: Metadata = {
  title: "Portfolio editor",
  robots: { index: false, follow: false }
};

export default async function PortfolioCmsPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");

  const portfolio = await getPortfolioForWorkspace(session.workspaceId);

  return (
    <main id="main-content" className="shell min-h-[80vh] py-10 sm:py-14">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
        <Link href="/owner/drafts" className="text-xs font-semibold text-muted hover:text-foreground">← Back to project review</Link>
        <span className="status-pill">Build · Step 3 of 4</span>
      </div>
      <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow">Build · Portfolio</p>
          <h1 className="mt-2 text-3xl font-bold tracking-[-.055em] sm:text-4xl">Create your portfolio</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Let AI turn your professional information and projects into a complete website. You can direct changes in plain language and review every revision before publishing.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2"><span className="status-pill">Private workspace</span><Link href="/owner/templates" className="secondary-button">Preview website →</Link></div>
      </div>

      {!portfolio ? (
        <section className="surface-card p-7">
          <h2 className="text-lg font-bold">Portfolio setup is incomplete</h2>
          <p className="mt-2 text-sm leading-6 text-muted">Your portfolio is not ready yet. Return to the workspace overview and complete the setup first.</p>
          <Link href="/owner" className="secondary-button mt-5">Back to overview</Link>
        </section>
      ) : (
        <>
          <SiteLanguage initialLocale={portfolio.settings && ["en", "fr", "es"].includes(String(portfolio.settings.siteLocale)) ? portfolio.settings.siteLocale as "en" | "fr" | "es" : "en"} />
          <CmsEditors
            portfolioId={portfolio.id}
            workspaceId={session.workspaceId}
            hasExistingDesign={Boolean(portfolio.settings && typeof portfolio.settings === "object" && portfolio.settings.siteDesign && typeof portfolio.settings.siteDesign === "object" && "markup" in portfolio.settings.siteDesign)}
          />
        </>
      )}
    </main>
  );
}

async function CmsEditors({ portfolioId, workspaceId, hasExistingDesign }: { portfolioId: string; workspaceId: string; hasExistingDesign: boolean }) {
  const db = getDatabase();
  // Fetch the CMS snapshot in one SQL round trip. The Neon pool is deliberately
  // kept at one connection per serverless instance, so Promise.all over nine
  // independent queries only serialized network latency without adding capacity.
  const result = await db.execute(sql`
    SELECT
      (SELECT to_jsonb(profile_row) FROM (
        SELECT * FROM portfolio_profiles
        WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId} LIMIT 1
      ) profile_row) AS profile_row,
      COALESCE((SELECT jsonb_agg(to_jsonb(project_row) ORDER BY project_row."sortOrder", project_row."createdAt") FROM (
        SELECT id, title, slug, summary, description, category, status, technologies,
          image_url AS "imageUrl", demo_url AS "demoUrl", source_url AS "sourceUrl",
          featured, sort_order AS "sortOrder", created_at AS "createdAt"
        FROM portfolio_projects WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId}
      ) project_row), '[]'::jsonb) AS project_rows,
      (SELECT jsonb_build_object('revisionNumber', revision_number) FROM portfolio_revisions
        WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId}
        ORDER BY revision_number DESC LIMIT 1) AS revision_row,
      COALESCE((SELECT jsonb_agg(to_jsonb(row_data) ORDER BY row_data.sort_order, row_data.created_at) FROM (
        SELECT * FROM portfolio_experiences WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId}
      ) row_data), '[]'::jsonb) AS experiences,
      COALESCE((SELECT jsonb_agg(to_jsonb(row_data) ORDER BY row_data.sort_order, row_data.created_at) FROM (
        SELECT * FROM portfolio_educations WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId}
      ) row_data), '[]'::jsonb) AS educations,
      COALESCE((SELECT jsonb_agg(to_jsonb(row_data) ORDER BY row_data.sort_order, row_data.created_at) FROM (
        SELECT * FROM portfolio_skills WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId}
      ) row_data), '[]'::jsonb) AS skills,
      COALESCE((SELECT jsonb_agg(to_jsonb(row_data) ORDER BY row_data.sort_order, row_data.created_at) FROM (
        SELECT * FROM portfolio_social_links WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId}
      ) row_data), '[]'::jsonb) AS social_links,
      COALESCE((SELECT jsonb_agg(to_jsonb(row_data) ORDER BY row_data.sort_order, row_data.created_at) FROM (
        SELECT * FROM portfolio_pages WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId}
      ) row_data), '[]'::jsonb) AS pages,
      COALESCE((SELECT jsonb_agg(to_jsonb(row_data) ORDER BY row_data.sort_order, row_data.created_at) FROM (
        SELECT * FROM portfolio_sections WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId}
      ) row_data), '[]'::jsonb) AS sections
  `);

  type JsonRow = Record<string, unknown>;
  const data = result.rows[0] as {
    profile_row: JsonRow | null;
    project_rows: JsonRow[];
    revision_row: { revisionNumber: number } | null;
    experiences: JsonRow[];
    educations: JsonRow[];
    skills: JsonRow[];
    social_links: JsonRow[];
    pages: JsonRow[];
    sections: JsonRow[];
  };
  const camelizeRow = <T extends JsonRow>(row: T): T => Object.fromEntries(
    Object.entries(row).map(([key, value]) => [key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase()), value])
  ) as T;
  const profileRows = data.profile_row
    ? [camelizeRow(data.profile_row) as unknown as typeof portfolioProfiles.$inferSelect]
    : [];
  const projectRows = data.project_rows as unknown as Parameters<typeof ProjectManager>[0]["initialProjects"];
  const revisionRows = data.revision_row ? [data.revision_row] : [];
  type CmsRows = Parameters<typeof ContentManager>[0]["experiences"];
  const toCmsRows = (rows: JsonRow[]) => rows.map(camelizeRow) as unknown as CmsRows;
  const experiences = toCmsRows(data.experiences);
  const educations = toCmsRows(data.educations);
  const skills = toCmsRows(data.skills);
  const socialLinks = toCmsRows(data.social_links);
  const pages = toCmsRows(data.pages);
  const sections = toCmsRows(data.sections);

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
      <PortfolioStudio projectCount={projectRows.length} hasExistingDesign={hasExistingDesign} />
      <details className="surface-card p-5 sm:p-6">
        <summary className="cursor-pointer text-sm font-semibold">Fine-tune your information manually (optional)</summary>
        <div className="mt-5 space-y-6">
          <RevisionControls initialRevisionNumber={revisionRows[0]?.revisionNumber ?? 0} />
          <div className="grid items-start gap-6 xl:grid-cols-[.85fr_1.15fr]">
            <ProfileEditor key={String(storedProfile?.updatedAt ?? "empty-profile")} initialProfile={profile} />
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
      </details>
    </div>
  );
}
