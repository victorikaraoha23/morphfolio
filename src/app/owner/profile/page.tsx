import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { and, eq, sql } from "drizzle-orm";
import { ProfileEditor } from "@/components/owner/cms/profile-editor";
import { ProjectManager } from "@/components/owner/cms/project-manager";
import { ContentManager } from "@/components/owner/cms/content-manager";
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
  const [stored] = await db.select().from(portfolioProfiles).where(and(
    eq(portfolioProfiles.portfolioId, portfolio.id),
    eq(portfolioProfiles.workspaceId, session.workspaceId)
  )).limit(1);

  const profile = stored ? {
    displayName: stored.displayName,
    headline: stored.headline,
    biography: stored.biography,
    location: stored.location,
    avatarUrl: stored.avatarUrl,
    contactEmail: stored.contactEmail,
    availability: ["open_to_work", "open_to_collaboration", "not_available"].includes(stored.availability ?? "")
      ? stored.availability as "open_to_work" | "open_to_collaboration" | "not_available"
      : null
  } : null;

  const result = await db.execute(sql`
    SELECT
      COALESCE((SELECT jsonb_agg(to_jsonb(project_row) ORDER BY project_row."sortOrder", project_row."createdAt") FROM (
        SELECT id, title, slug, summary, description, category, status, technologies,
          image_url AS "imageUrl", demo_url AS "demoUrl", source_url AS "sourceUrl",
          featured, sort_order AS "sortOrder", created_at AS "createdAt"
        FROM portfolio_projects WHERE portfolio_id = ${portfolio.id} AND workspace_id = ${session.workspaceId}
      ) project_row), '[]'::jsonb) AS project_rows,
      COALESCE((SELECT jsonb_agg(to_jsonb(row_data) ORDER BY row_data.sort_order, row_data.created_at) FROM (
        SELECT * FROM portfolio_experiences WHERE portfolio_id = ${portfolio.id} AND workspace_id = ${session.workspaceId}
      ) row_data), '[]'::jsonb) AS experiences,
      COALESCE((SELECT jsonb_agg(to_jsonb(row_data) ORDER BY row_data.sort_order, row_data.created_at) FROM (
        SELECT * FROM portfolio_educations WHERE portfolio_id = ${portfolio.id} AND workspace_id = ${session.workspaceId}
      ) row_data), '[]'::jsonb) AS educations,
      COALESCE((SELECT jsonb_agg(to_jsonb(row_data) ORDER BY row_data.sort_order, row_data.created_at) FROM (
        SELECT * FROM portfolio_skills WHERE portfolio_id = ${portfolio.id} AND workspace_id = ${session.workspaceId}
      ) row_data), '[]'::jsonb) AS skills,
      COALESCE((SELECT jsonb_agg(to_jsonb(row_data) ORDER BY row_data.sort_order, row_data.created_at) FROM (
        SELECT * FROM portfolio_social_links WHERE portfolio_id = ${portfolio.id} AND workspace_id = ${session.workspaceId}
      ) row_data), '[]'::jsonb) AS social_links
  `);

  type JsonRow = Record<string, unknown>;
  const data = result.rows[0] as {
    project_rows: JsonRow[];
    experiences: JsonRow[];
    educations: JsonRow[];
    skills: JsonRow[];
    social_links: JsonRow[];
  };
  const camelizeRow = <T extends JsonRow>(row: T): T =>
    Object.fromEntries(Object.entries(row).map(([key, value]) => [
      key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase()),
      value
    ])) as T;

  const projectRows = data.project_rows as unknown as Parameters<typeof ProjectManager>[0]["initialProjects"];
  type CmsRows = Parameters<typeof ContentManager>[0]["experiences"];
  const toCmsRows = (rows: JsonRow[]) => rows.map(camelizeRow) as unknown as CmsRows;

  return (
    <main id="main-content" className="shell min-h-[80vh] py-10 sm:py-14">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">PORTFOLIO INFORMATION</p>
          <h1 className="mt-2 text-3xl font-bold tracking-[-.055em] sm:text-4xl">Your profile</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            Add the details, experience, education, skills and projects the AI should use when designing your portfolio.
          </p>
        </div>
        <Link href="/owner/cms" className="secondary-button">Back to Studio</Link>
      </div>

      <div className="mx-auto max-w-5xl space-y-7">
        <ProfileEditor key={String(stored?.updatedAt ?? "empty-profile")} initialProfile={profile} />
        <ProjectManager initialProjects={projectRows} />
        <ContentManager
          experiences={toCmsRows(data.experiences)}
          educations={toCmsRows(data.educations)}
          skills={toCmsRows(data.skills)}
          socialLinks={toCmsRows(data.social_links)}
        />
      </div>
    </main>
  );
}
