/**
 * Stable GitHub repository IDs verified against the GitHub API on 2026-11-28.
 * These IDs survive repository renames; display names and URLs remain owner-curated.
 */
export const curatedRepositoryIdentities = {
  "ai-slop-checker": { githubRepositoryId: "1416773142", fullName: "victorikaraoha23/Ai-slop-checker" },
  "blueprint-ai": { githubRepositoryId: "1432550833", fullName: "victorikaraoha23/BlueprintAI" },
  agentschat: { githubRepositoryId: "1360692509", fullName: "victorikaraoha23/Agentschat" },
  prismbyte: { githubRepositoryId: "1455178146", fullName: "victorikaraoha23/prismbyte" },
  "n8n-workflow-vault": { githubRepositoryId: "1429733959", fullName: "victorikaraoha23/N8N-PROJECTS" },
  "ai-engineering-rag": { githubRepositoryId: "1320409273", fullName: "victorikaraoha23/Ai-engineer" }
} as const;

export type CuratedProjectSlug = keyof typeof curatedRepositoryIdentities;
