import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/security/request-origin.mjs";
import { and, asc, desc, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getOwnerSession } from "@/lib/auth/session";
import { getDatabase } from "@/lib/db";
import { githubInstallations, ownerAuditEvents, projectContentVersions, projectOverrides, projects, repositories } from "@/lib/db/schema";
import { portfolioProjects } from "@/lib/db/cms-schema";
import { portfolios } from "@/lib/db/saas-schema";
import { buildApprovedPortfolioProject } from "@/lib/portfolio/approved-project.mjs";
import { projectProfileSchema } from "@/modules/intelligence/schemas";
import { apiErrorResponse } from "@/lib/api/errors";

export const runtime = "nodejs";
async function installationFor(ownerId: string, workspaceId: string) {
  const [row] = await getDatabase().select({ id: githubInstallations.id }).from(githubInstallations)
    .where(and(
      eq(githubInstallations.accountGithubId, BigInt(ownerId)),
      eq(githubInstallations.accountType, "user"),
      isNull(githubInstallations.uninstalledAt),
      eq(githubInstallations.workspaceId, workspaceId)
    )).limit(1);
  return row;
}
export async function GET() {
  const session = await getOwnerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!session.workspaceId) return NextResponse.json({ error: "Workspace context required." }, { status: 403 });
  const workspaceId = session.workspaceId;
  try {
    const installation = await installationFor(session.githubUserId, workspaceId);
    if (!installation) return NextResponse.json({ drafts: [] });
    const drafts = await getDatabase().select({
      projectId: projects.id, repositoryId: repositories.id, slug: projects.slug, versionId: projectContentVersions.id,
      publicationStatus: projects.publicationStatus, automaticUpdatesEnabled: projects.automaticUpdatesEnabled,
      versionNumber: projectContentVersions.versionNumber, content: projectContentVersions.content,
      evidence: projectContentVersions.evidenceReferences, sourceCommitSha: projectContentVersions.sourceCommitSha,
      sourceReadmeSha: projectContentVersions.sourceReadmeSha, createdAt: projectContentVersions.createdAt,
      fullName: repositories.fullName, htmlUrl: repositories.htmlUrl,
      description: repositories.description, visibility: repositories.visibility
    }).from(projectContentVersions)
      .innerJoin(projects, eq(projectContentVersions.projectId, projects.id))
      .innerJoin(repositories, eq(projects.repositoryId, repositories.id))
      .where(and(eq(projectContentVersions.status, "draft"), or(
        eq(projects.publicationStatus, "pending_review"),
        and(eq(projects.publicationStatus, "published"), eq(projects.automaticUpdatesEnabled, false))
      ), eq(repositories.installationId, installation.id), eq(repositories.visibility, "public"),
        eq(repositories.isAccessible, true), eq(repositories.isDeleted, false),
        eq(repositories.isDisabled, false), eq(repositories.ownerExcluded, false),
        eq(projectContentVersions.workspaceId, workspaceId),
        eq(projects.workspaceId, workspaceId),
        eq(repositories.workspaceId, workspaceId)))
      .orderBy(desc(projectContentVersions.createdAt));
    const seenProjects = new Set<string>();
    const latestDrafts = drafts.filter((draft) => {
      if (seenProjects.has(draft.projectId)) return false;
      seenProjects.add(draft.projectId);
      return true;
    });
    const projectIds = [...new Set(latestDrafts.map((draft) => draft.projectId))];
    const generatedByProject = new Map<string, Record<string, unknown>>();
    if (projectIds.length) {
      const generatedVersions = await getDatabase().select({
        projectId: projectContentVersions.projectId,
        content: projectContentVersions.content
      }).from(projectContentVersions)
        .where(and(inArray(projectContentVersions.projectId, projectIds), eq(projectContentVersions.creator, "ai"),
          eq(projectContentVersions.workspaceId, workspaceId)))
        .orderBy(asc(projectContentVersions.versionNumber));
      for (const version of generatedVersions) {
        if (!generatedByProject.has(version.projectId)) generatedByProject.set(version.projectId, version.content);
      }
    }
    return NextResponse.json({
      drafts: latestDrafts.map((draft) => ({
        ...draft,
        reviewType: draft.publicationStatus === "published" ? "update" : "first_publish",
        generatedContent: generatedByProject.get(draft.projectId) ?? draft.content
      }))
    });
  } catch (error) { return apiErrorResponse(error, { operation: "owner.drafts.list" }); }
}
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), projectId: z.string().uuid(), versionId: z.string().uuid() }).strict(),
  z.object({ action: z.literal("reject"), projectId: z.string().uuid(), versionId: z.string().uuid() }).strict(),
  z.object({ action: z.literal("publish_update"), projectId: z.string().uuid(), versionId: z.string().uuid() }).strict(),
  z.object({ action: z.literal("discard_update"), projectId: z.string().uuid(), versionId: z.string().uuid() }).strict(),
  z.object({ action: z.literal("edit"), projectId: z.string().uuid(), versionId: z.string().uuid(), content: projectProfileSchema }).strict()
]);
export async function PATCH(request: NextRequest) {
  const session = await getOwnerSession();
  if (!session) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!session.workspaceId) return NextResponse.json({ error: "Workspace context required." }, { status: 403 });
  const workspaceId = session.workspaceId;
  if (!isSameOriginRequest(request.headers.get("origin"), request.nextUrl.origin)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid draft review request." }, { status: 400 });
  try {
    const db = getDatabase();
    const installation = await installationFor(session.githubUserId, workspaceId);
    if (!installation) return NextResponse.json({ error: "GitHub is not connected." }, { status: 409 });
    const [draft] = await db.select({
      projectId: projects.id, repositoryId: repositories.id, slug: projects.slug, versionId: projectContentVersions.id, content: projectContentVersions.content,
      publicationStatus: projects.publicationStatus, automaticUpdatesEnabled: projects.automaticUpdatesEnabled,
      currentPublishedVersionId: projects.currentPublishedVersionId,
      sourceCommitSha: projectContentVersions.sourceCommitSha, sourceReadmeSha: projectContentVersions.sourceReadmeSha,
      evidence: projectContentVersions.evidenceReferences, fullName: repositories.fullName, htmlUrl: repositories.htmlUrl, homepage: repositories.homepage,
      visibility: repositories.visibility, isAccessible: repositories.isAccessible,
      isDeleted: repositories.isDeleted, isDisabled: repositories.isDisabled, ownerExcluded: repositories.ownerExcluded
    }).from(projectContentVersions).innerJoin(projects, eq(projectContentVersions.projectId, projects.id))
      .innerJoin(repositories, eq(projects.repositoryId, repositories.id))
      .where(and(eq(projects.id, parsed.data.projectId), eq(projectContentVersions.id, parsed.data.versionId),
        eq(projectContentVersions.status, "draft"), or(
          eq(projects.publicationStatus, "pending_review"),
          and(eq(projects.publicationStatus, "published"), eq(projects.automaticUpdatesEnabled, false))
        ), eq(repositories.installationId, installation.id),
        eq(projectContentVersions.workspaceId, workspaceId),
        eq(projects.workspaceId, workspaceId),
        eq(repositories.workspaceId, workspaceId))).limit(1);
    if (!draft) return NextResponse.json({ error: "Pending draft not found." }, { status: 404 });
    if (draft.visibility !== "public" || !draft.isAccessible || draft.isDeleted || draft.isDisabled || draft.ownerExcluded)
      return NextResponse.json({ error: "Repository is no longer eligible for publication." }, { status: 409 });
    if (parsed.data.action === "approve" && draft.publicationStatus !== "pending_review") {
      return NextResponse.json({ error: "This project update must be reviewed as an update, not a first publication." }, { status: 409 });
    }
    if ((parsed.data.action === "publish_update" || parsed.data.action === "discard_update") &&
        (draft.publicationStatus !== "published" || draft.automaticUpdatesEnabled)) {
      return NextResponse.json({ error: "This project is not waiting for a manual update review." }, { status: 409 });
    }
    if (parsed.data.action === "publish_update") {
      await db.transaction(async (tx) => {
        const [project] = await tx.select({
          id: projects.id, publicationStatus: projects.publicationStatus,
          automaticUpdatesEnabled: projects.automaticUpdatesEnabled,
          currentPublishedVersionId: projects.currentPublishedVersionId
        }).from(projects).where(and(
          eq(projects.id, draft.projectId), eq(projects.workspaceId, workspaceId)
        )).for("update").limit(1);
        if (!project || project.publicationStatus !== "published" || project.automaticUpdatesEnabled || !project.currentPublishedVersionId) {
          throw new Error("project_update_review_state_changed");
        }
        const [repository] = await tx.select({
          visibility: repositories.visibility, isAccessible: repositories.isAccessible,
          isDeleted: repositories.isDeleted, isDisabled: repositories.isDisabled,
          ownerExcluded: repositories.ownerExcluded
        }).from(repositories).where(and(
          eq(repositories.id, draft.repositoryId), eq(repositories.workspaceId, workspaceId)
        )).for("update").limit(1);
        if (!repository || repository.visibility !== "public" || !repository.isAccessible ||
            repository.isDeleted || repository.isDisabled || repository.ownerExcluded) {
          throw new Error("repository_no_longer_eligible");
        }
        const [nextVersion] = await tx.select({
          id: projectContentVersions.id, status: projectContentVersions.status
        }).from(projectContentVersions).where(and(
          eq(projectContentVersions.id, draft.versionId),
          eq(projectContentVersions.projectId, draft.projectId),
          eq(projectContentVersions.workspaceId, workspaceId)
        )).for("update").limit(1);
        if (!nextVersion || nextVersion.status !== "draft") throw new Error("project_update_draft_not_found");
        const [currentVersion] = await tx.select({ id: projectContentVersions.id })
          .from(projectContentVersions).where(and(
            eq(projectContentVersions.id, project.currentPublishedVersionId),
            eq(projectContentVersions.projectId, draft.projectId),
            eq(projectContentVersions.workspaceId, workspaceId),
            eq(projectContentVersions.status, "published")
          )).for("update").limit(1);
        if (!currentVersion) throw new Error("last_known_good_version_missing");
        await tx.update(projectContentVersions).set({ status: "superseded" }).where(and(
          eq(projectContentVersions.id, currentVersion.id), eq(projectContentVersions.workspaceId, workspaceId)
        ));
        await tx.update(projectContentVersions).set({ status: "rejected" }).where(and(
          eq(projectContentVersions.projectId, draft.projectId),
          eq(projectContentVersions.workspaceId, workspaceId),
          eq(projectContentVersions.status, "draft"),
          ne(projectContentVersions.id, nextVersion.id)
        ));
        await tx.update(projectContentVersions).set({ status: "published" }).where(and(
          eq(projectContentVersions.id, nextVersion.id), eq(projectContentVersions.workspaceId, workspaceId)
        ));
        await tx.update(projects).set({
          currentPublishedVersionId: nextVersion.id, updatedAt: new Date()
        }).where(and(eq(projects.id, draft.projectId), eq(projects.workspaceId, workspaceId)));
        await tx.insert(ownerAuditEvents).values({
          workspaceId, actorGithubUserId: BigInt(session.githubUserId),
          action: "project.update_published_after_review", targetType: "project", targetId: draft.projectId,
          metadata: { versionId: nextVersion.id, previousVersionId: currentVersion.id, repository: draft.fullName }
        });
      });
      return NextResponse.json({ success: true, action: "update_published" });
    }
    if (parsed.data.action === "discard_update") {
      await db.transaction(async (tx) => {
        await tx.update(projectContentVersions).set({ status: "rejected" }).where(and(
          eq(projectContentVersions.projectId, draft.projectId),
          eq(projectContentVersions.workspaceId, workspaceId),
          eq(projectContentVersions.status, "draft")
        ));
        await tx.insert(ownerAuditEvents).values({
          workspaceId, actorGithubUserId: BigInt(session.githubUserId),
          action: "project.update_discarded_after_review", targetType: "project", targetId: draft.projectId,
          metadata: { versionId: draft.versionId, repository: draft.fullName }
        });
      });
      return NextResponse.json({ success: true, action: "update_discarded" });
    }
    if (parsed.data.action === "approve") {
      const profile = projectProfileSchema.parse(draft.content);
      const imported = await db.transaction(async (tx) => {
        const [portfolio] = await tx.select({ id: portfolios.id }).from(portfolios)
          .where(eq(portfolios.workspaceId, workspaceId)).for("update").limit(1);
        if (!portfolio) throw new Error("portfolio_not_configured");

        await tx.execute(sql`SELECT approve_and_publish_project(
          ${draft.projectId}::uuid,
          ${draft.versionId}::uuid,
          ${session.githubUserId}::bigint
        )`);

        const [existingSource] = await tx.select({ id: portfolioProjects.id }).from(portfolioProjects)
          .where(and(eq(portfolioProjects.portfolioId, portfolio.id), eq(portfolioProjects.workspaceId, workspaceId), eq(portfolioProjects.sourceProjectId, draft.projectId))).limit(1);
        const [existingUrl] = existingSource ? [undefined] : await tx.select({ id: portfolioProjects.id }).from(portfolioProjects)
          .where(and(eq(portfolioProjects.portfolioId, portfolio.id), eq(portfolioProjects.workspaceId, workspaceId), eq(portfolioProjects.sourceUrl, draft.htmlUrl))).limit(1);

        if (existingSource || existingUrl) return false;

        const [nextOrder] = await tx.select({ value: sql<number>`coalesce(max(${portfolioProjects.sortOrder}), -1) + 1` })
          .from(portfolioProjects)
          .where(and(eq(portfolioProjects.portfolioId, portfolio.id), eq(portfolioProjects.workspaceId, workspaceId)));
        let demoUrl: string | null = null;
        try {
          const parsedHomepage = new URL(draft.homepage ?? "");
          if (parsedHomepage.protocol === "http:" || parsedHomepage.protocol === "https:") demoUrl = parsedHomepage.toString();
        } catch { /* Ignore malformed repository homepage metadata. */ }
        const content = buildApprovedPortfolioProject({
          projectId: draft.projectId,
          slug: draft.slug,
          profile,
          sourceUrl: draft.htmlUrl,
          demoUrl,
          sortOrder: Number(nextOrder?.value ?? 0)
        });
        const [created] = await tx.insert(portfolioProjects).values({
          portfolioId: portfolio.id,
          workspaceId,
          ...content
        }).onConflictDoNothing().returning({ id: portfolioProjects.id });
        if (created) {
          await tx.insert(ownerAuditEvents).values({
            workspaceId,
            actorGithubUserId: BigInt(session.githubUserId),
            action: "portfolio.project_imported_from_github",
            targetType: "portfolio_project",
            targetId: created.id,
            metadata: { sourceProjectId: draft.projectId, repository: draft.fullName }
          });
        }
        return Boolean(created);
      });
      return NextResponse.json({ success: true, action: "approved", importedToPortfolio: imported });
    }
    if (parsed.data.action === "reject") {
      await db.transaction(async (tx) => {
        await tx.update(projectContentVersions).set({ status: "rejected" }).where(and(
          eq(projectContentVersions.id, draft.versionId), eq(projectContentVersions.projectId, draft.projectId),
          eq(projectContentVersions.workspaceId, workspaceId)
        ));
        await tx.update(projects).set({ publicationStatus: "excluded", updatedAt: new Date() }).where(and(
          eq(projects.id, draft.projectId), eq(projects.publicationStatus, "pending_review"),
          eq(projects.workspaceId, workspaceId)
        ));
        await tx.insert(ownerAuditEvents).values({ workspaceId, actorGithubUserId: BigInt(session.githubUserId), action: "project.draft_rejected", targetType: "project", targetId: draft.projectId, metadata: { versionId: draft.versionId, repository: draft.fullName } });
      });
      return NextResponse.json({ success: true, action: "rejected" });
    }
    const content = projectProfileSchema.parse(parsed.data.content);
    const evidenceIds = new Set((draft.evidence as Array<{ id?: unknown }>).map((item) => item.id).filter((id): id is string => typeof id === "string"));
    const refs = [...content.summaryEvidenceIds, ...content.highlights.flatMap((item) => item.evidenceIds)];
    if (refs.some((id) => !evidenceIds.has(id))) return NextResponse.json({ error: "Profile references evidence that is not in this draft." }, { status: 400 });
    const [generatedVersion] = await db.select({ content: projectContentVersions.content })
      .from(projectContentVersions)
      .where(and(eq(projectContentVersions.projectId, draft.projectId), eq(projectContentVersions.workspaceId, workspaceId), eq(projectContentVersions.creator, "ai")))
      .orderBy(asc(projectContentVersions.versionNumber)).limit(1);
    const generatedContent = (generatedVersion?.content ?? draft.content) as Record<string, unknown>;
    const versionId = await db.transaction(async (tx) => {
      await tx.select({ id: projects.id }).from(projects).where(and(eq(projects.id, draft.projectId), eq(projects.workspaceId, workspaceId))).for("update");
      const [latest] = await tx.select({ versionNumber: projectContentVersions.versionNumber }).from(projectContentVersions)
        .where(and(eq(projectContentVersions.projectId, draft.projectId), eq(projectContentVersions.workspaceId, workspaceId))).orderBy(desc(projectContentVersions.versionNumber)).limit(1);
      const [created] = await tx.insert(projectContentVersions).values({
        workspaceId,
        projectId: draft.projectId, versionNumber: (latest?.versionNumber ?? 0) + 1, content,
        evidenceReferences: draft.evidence, sourceCommitSha: draft.sourceCommitSha, sourceReadmeSha: draft.sourceReadmeSha,
        status: "draft", creator: "owner"
      }).returning({ id: projectContentVersions.id });
      if (!created) throw new Error("owner_draft_creation_failed");
      for (const [fieldPath, value] of Object.entries(content)) {
        if (JSON.stringify(value) === JSON.stringify(generatedContent[fieldPath])) {
          await tx.delete(projectOverrides).where(and(
            eq(projectOverrides.projectId, draft.projectId),
            eq(projectOverrides.fieldPath, fieldPath),
            eq(projectOverrides.workspaceId, workspaceId)
          ));
        } else {
          await tx.insert(projectOverrides).values({
            workspaceId,
            projectId: draft.projectId, fieldPath, value, ownerGithubUserId: BigInt(session.githubUserId)
          }).onConflictDoUpdate({
            target: [projectOverrides.projectId, projectOverrides.fieldPath],
            set: { value, ownerGithubUserId: BigInt(session.githubUserId), updatedAt: new Date() }
          });
        }
      }
      await tx.insert(ownerAuditEvents).values({ workspaceId, actorGithubUserId: BigInt(session.githubUserId), action: "project.draft_edited", targetType: "project", targetId: draft.projectId, metadata: { previousVersionId: draft.versionId, versionId: created.id, repository: draft.fullName } });
      return created.id;
    });
    return NextResponse.json({ success: true, action: "edited", versionId });
  } catch (error) { return apiErrorResponse(error, { operation: "owner.drafts.review" }); }
}
