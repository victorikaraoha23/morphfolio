import test from "node:test";
import assert from "node:assert/strict";
import { buildApprovedPortfolioProject } from "../src/lib/portfolio/approved-project.mjs";

test("approved GitHub profile maps into a CMS project without inventing completion or featured status", () => {
  const project = buildApprovedPortfolioProject({
    projectId: "project-1",
    slug: "sample-tool",
    sourceUrl: "https://github.com/example/sample-tool",
    demoUrl: "https://sample.example",
    sortOrder: 4,
    profile: {
      displayName: "Sample Tool",
      tagline: "A useful developer tool.",
      summary: "A concise evidence-backed overview.",
      category: "Developer Tools",
      technologies: ["TypeScript", "Next.js"],
      highlights: [{ statement: "Provides a focused workflow." }]
    }
  });

  assert.deepEqual(project, {
    sourceProjectId: "project-1",
    title: "Sample Tool",
    slug: "sample-tool",
    summary: "A useful developer tool.",
    description: "A concise evidence-backed overview.\n\n• Provides a focused workflow.",
    category: "Developer Tools",
    status: "in_progress",
    technologies: ["TypeScript", "Next.js"],
    imageUrl: null,
    demoUrl: "https://sample.example",
    sourceUrl: "https://github.com/example/sample-tool",
    featured: false,
    sortOrder: 4
  });
});

test("approved GitHub profile mapping bounds generated fields and handles missing optional content", () => {
  const project = buildApprovedPortfolioProject({
    projectId: "project-2",
    slug: "empty-project",
    sourceUrl: "https://github.com/example/empty-project",
    profile: { displayName: "Empty", technologies: [], highlights: [] }
  });

  assert.equal(project.summary, null);
  assert.equal(project.description, null);
  assert.equal(project.demoUrl, null);
  assert.equal(project.featured, false);
  assert.equal(project.status, "in_progress");
  assert.deepEqual(project.technologies, []);
});


test("draft approval imports the approved project into the workspace portfolio in the same transaction", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../src/app/api/owner/drafts/route.ts", import.meta.url), "utf8");
  const approval = source.slice(source.indexOf('if (parsed.data.action === "approve")'), source.indexOf('if (parsed.data.action === "reject")'));
  assert.match(approval, /db\.transaction\(async \(tx\)/);
  assert.match(approval, /tx\.execute\(sql`SELECT approve_and_publish_project/);
  assert.match(approval, /tx\.insert\(portfolioProjects\)/);
  assert.match(approval, /sourceProjectId, draft\.projectId/);
  assert.match(approval, /existingSource \|\| existingUrl/);
  assert.doesNotMatch(approval, /onConflictDoUpdate/);
});


test("review UI makes the approval and live-site publishing boundary explicit", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../src/components/owner/draft-review.tsx", import.meta.url), "utf8");
  assert.match(source, /Add to portfolio/);
  assert.match(source, /Nothing is published until you choose Add to portfolio and then Publish/);
  assert.match(source, /What should visitors know about this project/);
  assert.doesNotMatch(source, /JSON editor|evidence IDs|textarea value={editor}/);
});
