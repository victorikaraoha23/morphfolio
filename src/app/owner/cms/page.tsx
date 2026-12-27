import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { ProjectManager } from "@/components/owner/cms/project-manager";
import { RevisionControls } from "@/components/owner/cms/revision-controls";
import { ContentManager } from "@/components/owner/cms/content-manager";
import { PortfolioStudio } from "@/components/owner/cms/portfolio-studio";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
import { portfolioSnapshotSchema } from "@/lib/cms/snapshot";
import { renderFolioEditorial } from "@/lib/templates/folio-editorial";

export const metadata: Metadata = { title: "Portfolio editor", robots: { index: false, follow: false } };
export default async function PortfolioCmsPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");
  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  return <main id="main-content" className="workspace-studio-page">{!portfolio ? <section className="surface-card p-7"><h2 className="text-lg font-bold">Portfolio setup is incomplete</h2><p className="mt-2 text-sm leading-6 text-muted">Your portfolio is not ready yet. Return to the workspace overview and complete the setup first.</p><Link href="/owner" className="secondary-button mt-5">Back to overview</Link></section> : <CmsEditors portfolioId={portfolio.id} workspaceId={session.workspaceId} hasExistingDesign={Boolean(portfolio.settings && typeof portfolio.settings === "object" && portfolio.settings.siteDesign && typeof portfolio.settings.siteDesign === "object" && "pages" in portfolio.settings.siteDesign)} />}</main>;
}
async function CmsEditors({ portfolioId, workspaceId, hasExistingDesign }: { portfolioId: string; workspaceId: string; hasExistingDesign: boolean }) {
  const db = getDatabase();
  const result = await db.execute(sql`
    SELECT
      COALESCE((SELECT jsonb_agg(to_jsonb(project_row) ORDER BY project_row."sortOrder", project_row."createdAt") FROM (SELECT id, title, slug, summary, description, category, status, technologies, image_url AS "imageUrl", demo_url AS "demoUrl", source_url AS "sourceUrl", featured, sort_order AS "sortOrder", created_at AS "createdAt" FROM portfolio_projects WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId}) project_row), '[]'::jsonb) AS project_rows,
      (SELECT jsonb_build_object('revisionNumber', revision_number, 'snapshot', snapshot) FROM portfolio_revisions WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId} ORDER BY revision_number DESC LIMIT 1) AS revision_row,
      (SELECT jsonb_build_object('lastPublishedRevisionNumber', last_published_revision_number, 'lastKnownGoodCommitSha', last_known_good_commit_sha) FROM portfolio_publication_targets WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId} LIMIT 1) AS publication_target,
      COALESCE((SELECT jsonb_agg(to_jsonb(row_data) ORDER BY row_data.sort_order, row_data.created_at) FROM (SELECT * FROM portfolio_experiences WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId}) row_data), '[]'::jsonb) AS experiences,
      COALESCE((SELECT jsonb_agg(to_jsonb(row_data) ORDER BY row_data.sort_order, row_data.created_at) FROM (SELECT * FROM portfolio_educations WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId}) row_data), '[]'::jsonb) AS educations,
      COALESCE((SELECT jsonb_agg(to_jsonb(row_data) ORDER BY row_data.sort_order, row_data.created_at) FROM (SELECT * FROM portfolio_skills WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId}) row_data), '[]'::jsonb) AS skills,
      COALESCE((SELECT jsonb_agg(to_jsonb(row_data) ORDER BY row_data.sort_order, row_data.created_at) FROM (SELECT * FROM portfolio_social_links WHERE portfolio_id = ${portfolioId} AND workspace_id = ${workspaceId}) row_data), '[]'::jsonb) AS social_links
  `);
  type JsonRow = Record<string, unknown>;
  const data = result.rows[0] as { project_rows: JsonRow[]; revision_row: { revisionNumber: number; snapshot: unknown } | null; publication_target: { lastPublishedRevisionNumber: number | null; lastKnownGoodCommitSha: string | null } | null; experiences: JsonRow[]; educations: JsonRow[]; skills: JsonRow[]; social_links: JsonRow[] };
  const camelizeRow = <T extends JsonRow>(row: T): T => Object.fromEntries(Object.entries(row).map(([key, value]) => [key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase()), value])) as T;
  const projectRows = data.project_rows as unknown as Parameters<typeof ProjectManager>[0]["initialProjects"];
  const revisionRows = data.revision_row ? [data.revision_row] : [];
  type CmsRows = Parameters<typeof ContentManager>[0]["experiences"];
  const toCmsRows = (rows: JsonRow[]) => rows.map(camelizeRow) as unknown as CmsRows;
  const experiences = toCmsRows(data.experiences); const educations = toCmsRows(data.educations); const skills = toCmsRows(data.skills); const socialLinks = toCmsRows(data.social_links);
  const parsedRevision = data.revision_row ? portfolioSnapshotSchema.safeParse(data.revision_row.snapshot) : null;
  const snapshot = parsedRevision?.success ? parsedRevision.data : null;
  const hasAiDesign = Boolean(snapshot?.design && "pages" in snapshot.design);
  const isCurrentPublishedRevision = Boolean(data.revision_row && data.publication_target?.lastKnownGoodCommitSha && data.publication_target.lastPublishedRevisionNumber === data.revision_row.revisionNumber);
  const rendered = snapshot && (hasAiDesign || isCurrentPublishedRevision) ? renderFolioEditorial(snapshot) : null;
  const previewPages = rendered && snapshot ? Object.entries(rendered.files).filter(([filename]) => filename.endsWith(".html")).map(([filename, html]) => { const slug = filename === "index.html" ? "home" : filename.replace(/\.html$/, ""); const page = snapshot.design && "pages" in snapshot.design ? snapshot.design.pages.find((item) => item.slug === slug) : undefined; return { slug, title: page?.title ?? (slug === "home" ? "Home" : slug), html }; }) : [];
  return <div className="studio-page-stack"><PortfolioStudio projectCount={projectRows.length} hasExistingDesign={hasExistingDesign || hasAiDesign || isCurrentPublishedRevision} previewPages={previewPages} revisionNumber={data.revision_row?.revisionNumber ?? 0} /><details className="studio-settings surface-card p-5 sm:p-6"><summary className="cursor-pointer text-sm font-semibold">Content tools <span>Optional · Manage projects and structured details</span></summary><div className="mt-5 space-y-6"><RevisionControls initialRevisionNumber={revisionRows[0]?.revisionNumber ?? 0} /><ProjectManager initialProjects={projectRows} /><ContentManager experiences={experiences} educations={educations} skills={skills} socialLinks={socialLinks} /></div></details></div>;
}
