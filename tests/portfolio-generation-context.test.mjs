import test from "node:test";
import assert from "node:assert/strict";
import { redactPortfolioGenerationContext } from "../src/lib/jobs/portfolio-generation-context.ts";

test("redacts contact details, raw links and GitHub evidence identifiers while preserving availability", () => {
  const source = {
    portfolio: { name: "Example" },
    profile: { displayName: "Alex", headline: "Engineer", biography: "Contact me at alex.private@example.test or https://private.test", location: "London", avatarUrl: "https://private.test/avatar.png", contactEmail: "alex.private@example.test", availability: "Open" },
    projects: [{ title: "Civic Map", slug: "civic-map", summary: "See https://private.test", description: "Email alex.private@example.test", category: "Civic tech", status: "Complete", technologies: ["React"], imageUrl: "https://private.test/image.png", demoUrl: "https://private.test/demo", sourceUrl: "https://github.com/private/repo", featured: true, githubSource: { repository: { fullName: "private/repo", url: "https://github.com/private/repo", description: "See https://private.test", defaultBranch: "main", visibility: "private" }, approvedProjectProfile: { problem: "Residents need better access to local data", contactEmail: "alex.private@example.test" }, selectedEvidenceReferences: [{ path: "src/map.tsx", excerpt: "Renders local data layers from verified API responses." }], sourceCommitSha: "private-commit-sha" } }],
    skills: [],
    experiences: [{ role: "Engineer", organization: "Studio", description: "Built https://private.test", location: null, startDate: null, endDate: null, isCurrent: true }],
    educations: [{ institution: "University", qualification: "BSc", fieldOfStudy: "CS", description: null, credentialUrl: "https://private.test/certificate", startDate: null, endDate: null }],
    socialLinks: [{ platform: "GitHub", label: "Code", url: "https://github.com/private" }]
  };
  const safe = redactPortfolioGenerationContext(source);
  const serialized = JSON.stringify(safe);
  assert.doesNotMatch(serialized, /alex\.private@example\.test|https:\/\/private\.test|github\.com\/private|private\/repo|private-commit-sha|NOT_A_REAL_TEST_VALUE_123456|NOT_A_REAL_PASSWORD_123456/);
  assert.match(serialized, /approvedProjectProfile/);
  assert.match(serialized, /verified API responses/);
  assert.equal(safe.profile.contactEmail, null);
  assert.equal(safe.profile.avatarUrl, null);
  assert.equal(safe.profile.hasContact, true);
  assert.equal(safe.profile.hasAvatar, true);
  assert.equal(safe.projects[0].demoUrl, null);
  assert.equal(safe.projects[0].hasDemo, true);
  assert.equal(safe.projects[0].hasSource, true);
  assert.equal(safe.projects[0].hasImage, true);
  assert.equal(safe.projects[0].summary, "See");
  assert.equal(safe.educations[0].credentialUrl, null);
  assert.equal(safe.educations[0].hasCredential, true);
  assert.equal(safe.socialLinks[0].url, null);
  assert.equal(safe.socialLinks[0].hasUrl, true);
});
