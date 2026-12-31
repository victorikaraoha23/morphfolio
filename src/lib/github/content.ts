import "server-only";

import { createRepositorySourceFingerprint } from "@/lib/github/source-fingerprint.mjs";
import { getSafeAiErrorCode } from "@/lib/ai/error-code.mjs";

import { createHash } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDatabase } from "@/lib/db";
import {
  aiGenerationRuns, aiUsageEvents, backgroundJobs, githubInstallations, ownerAuditEvents,
  projectContentVersions, projectOverrides, projects, repositories, repositorySnapshots
} from "@/lib/db/schema";
import { getAnalysisModelId } from "@/lib/ai/openrouter";
import { reserveAiGeneration, completeAiGeneration } from "@/lib/ai/usage";
import { getInstallationRepositoryHeadCommit, getInstallationRepositoryMetadata, getInstallationRepositoryReadme } from "@/lib/github/app";
import { analyzeRepository } from "@/modules/intelligence/analyze-repository";
import { projectProfileSchema, type ProjectProfile } from "@/modules/intelligence/schemas";
import { publishValidatedProjectUpdate, unpublishIneligibleProject } from "@/lib/db/publication";

const MAX_README_CHARS = 20_000;
const PROMPT_VERSION = "repository-profile-v1";
const SCHEMA_VERSION = "project-profile-v1";
const CURATED_REPOSITORIES = new Set([
  "victorikaraoha23/ai-slop-checker", "victorikaraoha23/blueprintai",
  "victorikaraoha23/agentschat", "victorikaraoha23/prismbyte",
  "victorikaraoha23/n8n-projects", "victorikaraoha23/ai-engineer"
]);

function isValidHomepage(value: string | null): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch { return null; }
}

function buildEvidence(description: string | null, readme: string) {
  const evidence: Array<{ id: string; source: "repository_metadata" | "readme"; excerpt: string }> = [];
  if (description?.trim()) evidence.push({
    id: "repository-description", source: "repository_metadata",
    excerpt: description.trim().slice(0, 1_200)
  });
  const normalized = readme.replace(/\r\n/g, "\n").trim();
  const firstParagraph = normalized.split(/\n\s*\n/).find((part) => part.trim() && !/^\s*#/m.test(part));
  if (firstParagraph) evidence.push({
    id: "readme-introduction", source: "readme",
    excerpt: firstParagraph.replace(/\s+/g, " ").trim().slice(0, 1_200)
  });
  const sections = normalized.split(/(?=^#{1,3}\s+)/m).slice(1, 8);
  for (let index = 0; index < sections.length && evidence.length < 12; index += 1) {
    const section = sections[index].trim();
    if (section) evidence.push({
      id: `readme-section-${index + 1}`, source: "readme",
      excerpt: section.replace(/\s+/g, " ").slice(0, 1_200)
    });
  }
  if (!evidence.some((item) => item.source === "readme")) evidence.push({
    id: "readme-content", source: "readme",
    excerpt: normalized.replace(/\s+/g, " ").slice(0, 1_200)
  });
  return evidence;
}

function mergeOwnerOverrides(profile: ProjectProfile, overrides: Array<{ fieldPath: string; value: unknown }>) {
  const merged: Record<string, unknown> = { ...profile };
  const allowed = new Set(Object.keys(projectProfileSchema.shape));
  for (const override of overrides) if (allowed.has(override.fieldPath)) merged[override.fieldPath] = override.value;
  return projectProfileSchema.parse(merged);
}

function slugBase(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) || "github-project";
}

export async function enqueuePendingRepositoryContentJobs(ownerGithubUserId: number, workspaceId: string) {
  const db = getDatabase();
  const [installation] = await db.select({ id: githubInstallations.id })
    .from(githubInstallations).where(and(
      eq(githubInstallations.workspaceId, workspaceId),
      eq(githubInstallations.accountGithubId, BigInt(ownerGithubUserId)),
      eq(githubInstallations.accountType, "user"),
      isNull(githubInstallations.uninstalledAt)
    )).limit(1);
  if (!installation) return 0;

  const candidates = await db.select({
    id: repositories.id, workspaceId: repositories.workspaceId, visibility: repositories.visibility,
    privateAnalysisOptIn: repositories.privateAnalysisOptIn
  }).from(repositories).where(and(
    eq(repositories.workspaceId, workspaceId),
    eq(repositories.installationId, installation.id),
    eq(repositories.isAccessible, true),
    eq(repositories.isDeleted, false),
    eq(repositories.isDisabled, false),
    eq(repositories.ownerExcluded, false),
    eq(repositories.analysisEnabled, true),
    eq(repositories.syncStatus, "pending")
  )).limit(50);

  let enqueued = 0;
  for (const repository of candidates) {
    if (repository.visibility !== "public" && !repository.privateAnalysisOptIn) {
      await db.update(repositories).set({
        syncStatus: "succeeded", safeErrorCode: "private_analysis_not_enabled", updatedAt: new Date()
      }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
      continue;
    }
    const [job] = await db.insert(backgroundJobs).values({
      workspaceId,
      jobType: "github_repository_content_sync", status: "queued",
      payload: { repositoryId: repository.id, triggerType: "webhook" },
      dedupeKey: `repository-content:${repository.id}`
    }).onConflictDoNothing().returning({ id: backgroundJobs.id });
    if (job) enqueued += 1;
  }
  return enqueued;
}

export async function enqueueRepositoryContentSync(repositoryId: string, workspaceId: string, triggerType: "webhook" | "reconciliation" = "webhook") {
  const db = getDatabase();
  const [repository] = await db.select({ workspaceId: repositories.workspaceId }).from(repositories)
    .where(and(eq(repositories.id, repositoryId), eq(repositories.workspaceId, workspaceId))).limit(1);
  if (!repository?.workspaceId) return false;
  const [job] = await db.insert(backgroundJobs).values({
    workspaceId: repository.workspaceId,
    jobType: "github_repository_content_sync", status: "queued",
    payload: { repositoryId, triggerType },
    dedupeKey: `repository-content:${repositoryId}`
  }).onConflictDoNothing().returning({ id: backgroundJobs.id });
  return Boolean(job);
}

export async function syncRepositoryReadmeAndGenerateDraft(
  repositoryId: string, workspaceId: string, triggerRef?: string,
  options: { deadlineAtMs?: number } = {}
) {
  // The worker supplies an absolute deadline measured from before job claim.
  // Keep a conservative standalone budget for local/preview callers.
  const aiDeadlineAtMs = options.deadlineAtMs ?? Date.now() + 45_000;
  const db = getDatabase();
  const [repository] = await db.select().from(repositories).where(and(eq(repositories.id, repositoryId), eq(repositories.workspaceId, workspaceId))).limit(1);
  if (!repository) throw new Error("repository_not_found");
  if (!repository.installationId || !repository.isAccessible || repository.isDeleted || repository.isDisabled) {
    return { status: "skipped" as const, reason: "repository_ineligible" };
  }
  if (repository.ownerExcluded || !repository.analysisEnabled) {
    await db.update(repositories).set({
      syncStatus: "succeeded", safeErrorCode: "repository_excluded_from_analysis",
      lastSyncedAt: new Date(), updatedAt: new Date()
    }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
    return { status: "skipped" as const, reason: "repository_excluded_from_analysis" };
  }
  const isPublic = repository.visibility === "public";
  if (!isPublic && !repository.privateAnalysisOptIn) {
    await db.update(repositories).set({
      syncStatus: "succeeded", safeErrorCode: "private_analysis_not_enabled",
      lastSyncedAt: new Date(), updatedAt: new Date()
    }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
    return { status: "skipped" as const, reason: "private_analysis_not_enabled" };
  }
  if (!repository.defaultBranch) {
    await db.update(repositories).set({
      syncStatus: "succeeded", safeErrorCode: "default_branch_missing",
      lastSyncedAt: new Date(), updatedAt: new Date()
    }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
    return { status: "skipped" as const, reason: "default_branch_missing" };
  }

  const [installation] = await db.select({
    githubInstallationId: githubInstallations.githubInstallationId,
    accountGithubId: githubInstallations.accountGithubId,
    uninstalledAt: githubInstallations.uninstalledAt
  }).from(githubInstallations).where(and(eq(githubInstallations.id, repository.installationId), eq(githubInstallations.workspaceId, workspaceId))).limit(1);
  if (!installation || installation.uninstalledAt) throw new Error("installation_not_connected");

  const installationId = Number(installation.githubInstallationId);
  const metadata = await getInstallationRepositoryMetadata(
    installationId, repository.ownerLogin, repository.name
  );
  if (!metadata) {
    await db.update(repositories).set({
      isDeleted: true, isAccessible: false, syncStatus: "inaccessible",
      safeErrorCode: "repository_not_found", updatedAt: new Date()
    }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
    const [deletedProject] = await db.select({ id: projects.id }).from(projects)
      .where(and(eq(projects.repositoryId, repository.id), eq(projects.workspaceId, workspaceId))).limit(1);
    if (deletedProject) await unpublishIneligibleProject(deletedProject.id);
    return { status: "skipped" as const, reason: "repository_not_found" };
  }
  if (metadata.owner.id !== Number(installation.accountGithubId)) {
    throw new Error("repository_owner_mismatch");
  }

  const visibility = metadata.visibility ?? (metadata.private ? "private" : "public");
  const metadataHash = createHash("sha256").update(JSON.stringify({
    ownerLogin: metadata.owner.login, name: metadata.name, fullName: metadata.full_name,
    htmlUrl: metadata.html_url, defaultBranch: metadata.default_branch,
    description: metadata.description, homepage: metadata.homepage ?? null,
    visibility, archived: metadata.archived, fork: metadata.fork,
    disabled: metadata.disabled ?? false
  })).digest("hex");
  // Do not let metadata fetched before a lifecycle webhook or owner setting
  // change overwrite the newer database state. The initial row read is our
  // optimistic concurrency token; a lost compare-and-set must stop this sync.
  const [metadataUpdate] = await db.update(repositories).set({
    ownerLogin: metadata.owner.login, name: metadata.name, fullName: metadata.full_name,
    htmlUrl: metadata.html_url, defaultBranch: metadata.default_branch,
    description: metadata.description, homepage: metadata.homepage ?? null,
    visibility, isArchived: metadata.archived, isFork: metadata.fork,
    isDisabled: metadata.disabled ?? false, isDeleted: false,
    isAccessible: !(metadata.disabled ?? false), metadataHash,
    syncStatus: (metadata.disabled ?? false) ? "inaccessible" : "syncing",
    safeErrorCode: (metadata.disabled ?? false) ? "repository_disabled" : null,
    updatedAt: new Date()
  }).where(and(
    eq(repositories.id, repository.id),
    eq(repositories.workspaceId, workspaceId),
    eq(repositories.visibility, repository.visibility),
    eq(repositories.privateAnalysisOptIn, repository.privateAnalysisOptIn),
    eq(repositories.isAccessible, repository.isAccessible),
    eq(repositories.isDeleted, repository.isDeleted),
    eq(repositories.isDisabled, repository.isDisabled),
    eq(repositories.ownerExcluded, repository.ownerExcluded),
    eq(repositories.analysisEnabled, repository.analysisEnabled),
    eq(repositories.fullName, repository.fullName),
    repository.defaultBranch === null
      ? isNull(repositories.defaultBranch)
      : eq(repositories.defaultBranch, repository.defaultBranch),
    repository.metadataHash === null
      ? isNull(repositories.metadataHash)
      : eq(repositories.metadataHash, repository.metadataHash)
  )).returning({ id: repositories.id });

  if (!metadataUpdate) {
    return { status: "skipped" as const, reason: "repository_changed_during_sync" };
  }

  if ((metadata.disabled ?? false) || visibility !== "public") {
    const [linkedProject] = await db.select({ id: projects.id }).from(projects)
      .where(and(eq(projects.repositoryId, repository.id), eq(projects.workspaceId, workspaceId))).limit(1);
    if (linkedProject) await unpublishIneligibleProject(linkedProject.id);
  }
  if (metadata.disabled) return { status: "skipped" as const, reason: "repository_disabled" };

  const [currentRepository] = await db.select().from(repositories)
    .where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId))).limit(1);
  if (!currentRepository) throw new Error("repository_not_found");
  if (currentRepository.ownerExcluded || !currentRepository.analysisEnabled) {
    await db.update(repositories).set({
      syncStatus: "succeeded", safeErrorCode: "repository_excluded_from_analysis",
      lastSyncedAt: new Date(), updatedAt: new Date()
    }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
    return { status: "skipped" as const, reason: "repository_excluded_from_analysis" };
  }
  if (visibility !== "public" && !currentRepository.privateAnalysisOptIn) {
    await db.update(repositories).set({
      syncStatus: "succeeded", safeErrorCode: "private_analysis_not_enabled",
      lastSyncedAt: new Date(), updatedAt: new Date()
    }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
    return { status: "skipped" as const, reason: "private_analysis_not_enabled" };
  }
  if (!metadata.default_branch) {
    await db.update(repositories).set({
      syncStatus: "succeeded", safeErrorCode: "default_branch_missing",
      lastSyncedAt: new Date(), updatedAt: new Date()
    }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
    return { status: "skipped" as const, reason: "default_branch_missing" };
  }
  if (triggerRef && triggerRef !== `refs/heads/${metadata.default_branch}`) {
    await db.update(repositories).set({
      syncStatus: "succeeded", safeErrorCode: null, lastSyncedAt: new Date(),
      updatedAt: new Date()
    }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
    return { status: "skipped" as const, reason: "non_default_branch_push" };
  }

  const [consentBeforeReadme] = await db.select({
    visibility: repositories.visibility, privateAnalysisOptIn: repositories.privateAnalysisOptIn
  }).from(repositories).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId))).limit(1);
  if (!consentBeforeReadme ||
      (consentBeforeReadme.visibility !== "public" && !consentBeforeReadme.privateAnalysisOptIn)) {
    await db.update(repositories).set({
      syncStatus: "succeeded", safeErrorCode: "private_analysis_not_enabled",
      lastSyncedAt: new Date(), updatedAt: new Date()
    }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
    return { status: "skipped" as const, reason: "private_analysis_not_enabled" };
  }

  const headSha = await getInstallationRepositoryHeadCommit(
    installationId, metadata.owner.login, metadata.name, metadata.default_branch
  );
  const readme = await getInstallationRepositoryReadme(
    installationId, metadata.owner.login, metadata.name, metadata.default_branch
  );

  if (!readme) {
    await db.update(repositories).set({
      syncStatus: "succeeded", safeErrorCode: "readme_not_found",
      lastObservedCommitSha: headSha, lastReadmePath: null, lastReadmeSha: null,
      lastSyncedAt: new Date(), updatedAt: new Date()
    }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
    return { status: "skipped" as const, reason: "readme_not_found" };
  }
  if (readme.content.length > MAX_README_CHARS) throw new Error("readme_too_large");
  const [consentCheck] = await db.select({
    visibility: repositories.visibility, privateAnalysisOptIn: repositories.privateAnalysisOptIn
  }).from(repositories).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId))).limit(1);
  if (!consentCheck || (consentCheck.visibility !== "public" && !consentCheck.privateAnalysisOptIn)) {
    return { status: "skipped" as const, reason: "private_analysis_not_enabled" };
  }
  const contentHash = createRepositorySourceFingerprint({
    readmeSha: readme.sha,
    metadataHash,
    promptVersion: PROMPT_VERSION,
    schemaVersion: SCHEMA_VERSION
  });
  const [matchingRun] = await db.select({ id: aiGenerationRuns.id })
    .from(aiGenerationRuns).innerJoin(
      projectContentVersions,
      eq(projectContentVersions.generationRunId, aiGenerationRuns.id)
    ).where(and(
      eq(aiGenerationRuns.repositoryId, repository.id),
      eq(aiGenerationRuns.workspaceId, workspaceId),
      eq(projectContentVersions.workspaceId, workspaceId),
      eq(aiGenerationRuns.inputHash, contentHash),
      eq(aiGenerationRuns.status, "succeeded")
    )).orderBy(desc(aiGenerationRuns.createdAt)).limit(1);
  if (matchingRun) {
    await db.update(repositories).set({
      syncStatus: "succeeded", safeErrorCode: null, lastObservedCommitSha: headSha,
      lastReadmePath: readme.path, lastReadmeSha: readme.sha,
      lastSyncedAt: new Date(), updatedAt: new Date()
    }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
    return { status: "unchanged" as const, readmeSha: readme.sha };
  }

  const evidence = buildEvidence(metadata.description, readme.content);
  // Snapshot evidence can contain private README excerpts. Serialize its
  // insertion with lifecycle/consent updates by locking the repository row
  // and rechecking eligibility in the same transaction.
  const snapshotResult = await db.transaction(async (tx) => {
    const [freshRepository] = await tx.select({
      visibility: repositories.visibility,
      privateAnalysisOptIn: repositories.privateAnalysisOptIn,
      isAccessible: repositories.isAccessible,
      isDeleted: repositories.isDeleted,
      isDisabled: repositories.isDisabled,
      ownerExcluded: repositories.ownerExcluded,
      analysisEnabled: repositories.analysisEnabled
    }).from(repositories).where(and(
      eq(repositories.id, repository.id),
      eq(repositories.workspaceId, workspaceId)
    )).for("update").limit(1);

    if (!freshRepository || !freshRepository.isAccessible || freshRepository.isDeleted ||
        freshRepository.isDisabled || freshRepository.ownerExcluded || !freshRepository.analysisEnabled ||
        (freshRepository.visibility !== "public" && !freshRepository.privateAnalysisOptIn)) {
      return { eligible: false as const, snapshot: null };
    }

    let [existingSnapshot] = await tx.select({ id: repositorySnapshots.id }).from(repositorySnapshots)
      .where(and(
        eq(repositorySnapshots.repositoryId, repository.id),
        eq(repositorySnapshots.workspaceId, workspaceId),
        eq(repositorySnapshots.contentHash, contentHash)
      )).limit(1);
    if (!existingSnapshot) {
      [existingSnapshot] = await tx.insert(repositorySnapshots).values({
        workspaceId, repositoryId: repository.id, commitSha: headSha, readmePath: readme.path,
        readmeSha: readme.sha, readmeContent: null,
        metadata: {
          fullName: metadata.full_name, htmlUrl: metadata.html_url,
          description: metadata.description, homepage: metadata.homepage ?? null,
          defaultBranch: metadata.default_branch, visibility
        },
        evidence, contentHash
      }).returning({ id: repositorySnapshots.id });
    }
    if (!existingSnapshot) throw new Error("repository_snapshot_persistence_failed");
    return { eligible: true as const, snapshot: existingSnapshot };
  });

  if (!snapshotResult.eligible) {
    return { status: "skipped" as const, reason: "repository_changed_during_sync" };
  }
  const snapshot = snapshotResult.snapshot;

  const [latestConsent] = await db.select({
    visibility: repositories.visibility, privateAnalysisOptIn: repositories.privateAnalysisOptIn
  }).from(repositories).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId))).limit(1);
  if (!latestConsent || (latestConsent.visibility !== "public" && !latestConsent.privateAnalysisOptIn)) {
    await db.update(repositories).set({
      syncStatus: "succeeded", safeErrorCode: "private_analysis_not_enabled",
      lastSyncedAt: new Date(), updatedAt: new Date()
    }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
    return { status: "skipped" as const, reason: "private_analysis_not_enabled" };
  }

  // Preserve the six manually curated static projects until their explicit DB migration.
  if (CURATED_REPOSITORIES.has(metadata.full_name.toLowerCase())) {
    await db.update(repositories).set({
      lastObservedCommitSha: headSha, lastReadmePath: readme.path, lastReadmeSha: readme.sha,
      syncStatus: "succeeded", safeErrorCode: "curated_content_preserved",
      lastSyncedAt: new Date(), updatedAt: new Date()
    }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
    return { status: "curated_content_preserved" as const, readmeSha: readme.sha };
  }

  let [project] = await db.select().from(projects).where(and(eq(projects.repositoryId, repository.id), eq(projects.workspaceId, workspaceId))).limit(1);
  if (!project) {
    const base = slugBase(repository.name);
    const [collision] = await db.select({ id: projects.id }).from(projects).where(eq(projects.slug, base)).limit(1);
    const slug = collision ? `${base.slice(0, 56)}-${repository.githubRepositoryId.toString().slice(-10)}` : base;
    [project] = await db.insert(projects).values({
      workspaceId, repositoryId: repository.id, slug, publicationStatus: "pending_review",
      automaticUpdatesEnabled: true, featured: false
    }).returning();
    if (project) await db.insert(ownerAuditEvents).values({
      workspaceId, actorGithubUserId: installation.accountGithubId,
      action: "project.ai_draft_created", targetType: "github_repository",
      targetId: String(repository.id),
      metadata: { projectId: project.id, fullName: repository.fullName, sourceReadmeSha: readme.sha }
    });
  }
  if (!project) throw new Error("project_draft_creation_failed");

  let draft: typeof projectContentVersions.$inferSelect | undefined;

  if (!draft) {
    const [consentBeforeAI] = await db.select({
      visibility: repositories.visibility, privateAnalysisOptIn: repositories.privateAnalysisOptIn
    }).from(repositories).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId))).limit(1);
    if (!consentBeforeAI || (consentBeforeAI.visibility !== "public" && !consentBeforeAI.privateAnalysisOptIn)) {
      await db.update(repositories).set({
        syncStatus: "succeeded", safeErrorCode: "private_analysis_not_enabled",
        lastSyncedAt: new Date(), updatedAt: new Date()
      }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
      return { status: "skipped" as const, reason: "private_analysis_not_enabled" };
    }
    const reservation = await reserveAiGeneration({
      workspaceId, repositoryId: repository.id, feature: "repository_profile", inputHash: contentHash
    });
    if (!reservation.allowed) {
      const reason = reservation.reason === "monthly_limit" ? "ai_monthly_limit_reached" : "ai_generation_cooldown";
      await db.update(repositories).set({
        syncStatus: "succeeded", safeErrorCode: reason, lastSyncedAt: new Date(), updatedAt: new Date()
      }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
      return { status: "skipped" as const, reason };
    }
    const modelId = getAnalysisModelId();
    const [run] = await db.insert(aiGenerationRuns).values({
      workspaceId, repositoryId: repository.id, projectId: project.id, snapshotId: snapshot.id,
      modelId, promptVersion: PROMPT_VERSION, schemaVersion: SCHEMA_VERSION,
      status: "running", inputHash: contentHash, startedAt: new Date()
    }).returning({ id: aiGenerationRuns.id });
    if (!run) throw new Error("ai_run_creation_failed");

    const started = Date.now();
    try {
      const profile = await analyzeRepository({
        fullName: metadata.full_name, htmlUrl: metadata.html_url,
        description: metadata.description, primaryLanguage: null,
        languages: [], topics: [], stars: 0,
        homepage: isValidHomepage(metadata.homepage ?? null), evidence
      }, { deadlineAtMs: aiDeadlineAtMs, reserveMs: 12_000 });
      const overrides = await db.select({
        fieldPath: projectOverrides.fieldPath, value: projectOverrides.value
      }).from(projectOverrides).where(and(eq(projectOverrides.projectId, project.id), eq(projectOverrides.workspaceId, workspaceId)));
      const content = mergeOwnerOverrides(profile, overrides);
      const [latest] = await db.select({ versionNumber: projectContentVersions.versionNumber })
        .from(projectContentVersions).where(and(eq(projectContentVersions.projectId, project.id), eq(projectContentVersions.workspaceId, workspaceId)))
        .orderBy(desc(projectContentVersions.versionNumber)).limit(1);
      const persisted = await db.transaction(async (tx) => {
        const [freshRepository] = await tx.select({
          visibility: repositories.visibility,
          privateAnalysisOptIn: repositories.privateAnalysisOptIn
        }).from(repositories).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)))
          .for("update").limit(1);
        if (!freshRepository ||
            (freshRepository.visibility !== "public" && !freshRepository.privateAnalysisOptIn)) {
          return { consentRevoked: true as const, draft: null };
        }
        const [createdDraft] = await tx.insert(projectContentVersions).values({
          workspaceId, projectId: project.id, generationRunId: run.id,
          versionNumber: (latest?.versionNumber ?? 0) + 1,
          content, evidenceReferences: evidence, sourceCommitSha: headSha,
          sourceReadmeSha: readme.sha, status: "draft", creator: "ai"
        }).returning();
        if (!createdDraft) throw new Error("project_draft_persistence_failed");
        await tx.update(aiGenerationRuns).set({
          status: "succeeded", output: content, latencyMs: Date.now() - started,
          completedAt: new Date(), safeErrorCode: null
        }).where(and(eq(aiGenerationRuns.id, run.id), eq(aiGenerationRuns.workspaceId, workspaceId)));
        await tx.update(aiUsageEvents).set({
          status: "succeeded", completedAt: new Date(), safeErrorCode: null
        }).where(and(eq(aiUsageEvents.id, reservation.eventId), eq(aiUsageEvents.workspaceId, workspaceId)));
        return { consentRevoked: false as const, draft: createdDraft };
      });
      if (persisted.consentRevoked) {
        await completeAiGeneration(reservation.eventId, workspaceId, "failed", "private_analysis_opt_in_revoked");
        await db.update(aiGenerationRuns).set({
          status: "cancelled", output: null, safeErrorCode: "private_analysis_opt_in_revoked",
          completedAt: new Date(), latencyMs: Date.now() - started
        }).where(and(eq(aiGenerationRuns.id, run.id), eq(aiGenerationRuns.workspaceId, workspaceId)));
        await db.update(repositories).set({
          syncStatus: "succeeded", safeErrorCode: "private_analysis_not_enabled",
          lastSyncedAt: new Date(), updatedAt: new Date()
        }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));
        return { status: "skipped" as const, reason: "private_analysis_not_enabled" };
      }
      draft = persisted.draft;
    } catch (error) {
      const safeErrorCode = getSafeAiErrorCode(error);
      await completeAiGeneration(reservation.eventId, workspaceId, "failed", safeErrorCode);
      await db.update(aiGenerationRuns).set({
        status: "failed", latencyMs: Date.now() - started, completedAt: new Date(),
        safeErrorCode
      }).where(and(eq(aiGenerationRuns.id, run.id), eq(aiGenerationRuns.workspaceId, workspaceId)));
      throw new Error(safeErrorCode);
    }
  }

  if (project.publicationStatus === "published" && project.automaticUpdatesEnabled) {
    await publishValidatedProjectUpdate({ projectId: project.id, versionId: draft.id });
  }
  await db.update(repositories).set({
    lastObservedCommitSha: headSha, lastReadmePath: readme.path, lastReadmeSha: readme.sha,
    syncStatus: "succeeded", safeErrorCode: null, lastSyncedAt: new Date(), updatedAt: new Date()
  }).where(and(eq(repositories.id, repository.id), eq(repositories.workspaceId, workspaceId)));

  return {
    status: project.publicationStatus === "published" && project.automaticUpdatesEnabled
      ? "updated" as const : "draft_created" as const,
    projectId: project.id, versionId: draft.id, readmeSha: readme.sha
  };
}
