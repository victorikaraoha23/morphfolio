import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const publisher = readFileSync(new URL("../src/lib/github/publishing-git.ts", import.meta.url), "utf8");
const route = readFileSync(new URL("../src/app/api/owner/publishing/deployments/route.ts", import.meta.url), "utf8");
const client = readFileSync(new URL("../src/components/owner/publishing/publishing-deployments.tsx", import.meta.url), "utf8");

test("publisher pins the destination by immutable repository ID and verifies installation ownership", () => {
  assert.match(publisher, /\/repositories\/\$\{input\.repositoryId\}/);
  assert.match(publisher, /verifyPublishingInstallation\(input\.installationId, input\.expectedOwnerId\)/);
  assert.match(publisher, /repository\.owner\.id !== input\.expectedOwnerId/);
  assert.match(publisher, /repository\.archived \|\| repository\.disabled/);
});

test("publisher refuses branches without a matching ownership marker", () => {
  assert.match(publisher, /\.morphfolio-site\.json/);
  assert.match(publisher, /parsed\.data\.portfolioId !== input\.portfolioId/);
  assert.match(publisher, /branch_not_owned/);
  assert.match(publisher, /branch_ownership_marker_missing_or_invalid/);
});

test("publisher creates a complete Git tree and commit before advancing the dedicated ref", () => {
  assert.match(publisher, /\/git\/trees/);
  assert.match(publisher, /\/git\/commits/);
  assert.match(publisher, /force: false/);
  assert.match(publisher, /refs\/heads\/\$\{branch\}/);
  assert.doesNotMatch(publisher, /force: true/);
  assert.doesNotMatch(publisher, /base_tree/);
  assert.match(publisher, /const branch = input\.branchName/);
});

test("deployment endpoint requires owner auth and same-origin requests without a Pages precondition", () => {
  assert.match(route, /getOwnerSession\(\)/);
  assert.match(route, /isSameOriginRequest/);
  assert.match(route, /const publishRequestSchema = z\.object\(\{\}\)\.strict\(\)/);
  assert.doesNotMatch(route, /pagesConfirmed/);
  assert.match(route, /inArray\(portfolioDeployments\.status, \["queued", "running"\]\)/);
  assert.match(route, /lastKnownGoodCommitSha: result\.resultingCommitSha/);
  assert.match(route, /websiteUrl: siteUrl/);
  assert.match(route, /target: \{ \.\.\.target, websiteUrl \}/);
});

test("dashboard publishes without a Pages confirmation checkbox and shows setup guidance", () => {
  assert.doesNotMatch(client, /I have enabled GitHub Pages/);
  assert.match(client, /Publish website/);
  assert.match(client, /Enable GitHub Pages/);
  assert.match(client, /Review GitHub Pages settings/);
  assert.match(client, /Publish website/);
  assert.match(client, /Publishing history and recovery/);
  assert.match(client, /Visit your website/);
  assert.match(client, /href=\{websiteUrl\}/);
  assert.match(client, /latestSuccessfulDeployment && pages\?\.status === "configured" && websiteUrl/);
  assert.match(client, /Publish the latest saved portfolio revision, including your AI-generated changes/);
  assert.match(client, /websiteUrl: string/);
  assert.match(client, /setLoading\(true\)/);
  assert.match(client, /disabled=\{publishing \|\| !!rollingBackId \|\| !canPublish\}/);
  assert.match(client, /Pages configuration is informational/);
  assert.match(client, /Sending your latest portfolio revision to GitHub/);
  assert.match(client, /Idempotency-Key/);
});


const appClient = readFileSync(new URL("../src/lib/github/app.ts", import.meta.url), "utf8");
const repositorySetup = readFileSync(new URL("../src/app/api/owner/publishing/repositories/route.ts", import.meta.url), "utf8");
const setupUi = readFileSync(new URL("../src/components/owner/publishing/publishing-setup.tsx", import.meta.url), "utf8");

test("one GitHub App issues read-only sync tokens and repository-scoped publishing tokens", () => {
  assert.match(appClient, /permissions: \{ contents: "read" \}/);
  assert.match(appClient, /repository_ids: scope\.repositoryIds/);
  assert.match(appClient, /permissions\s*$/m);
  assert.match(appClient, /if \(cacheable\)/);
  assert.match(publisher, /repositoryIds: \[input\.repositoryId\]/);
  assert.match(publisher, /permissions: \{ contents: "write" \}/);
  assert.doesNotMatch(publisher, /publishing-app/);
});

test("publishing reuses the authenticated workspace installation without a second App install flow", () => {
  assert.match(repositorySetup, /githubInstallations/);
  assert.match(repositorySetup, /verifyPublishingInstallation/);
  assert.match(setupUi, /Refresh list/);
  assert.doesNotMatch(setupUi, /installation-id|Install Publishing App/);
  assert.doesNotMatch(repositorySetup, /installation_id/);
});

const pagesRoute = readFileSync(new URL("../src/app/api/owner/publishing/pages/route.ts", import.meta.url), "utf8");
const dashboardPage = readFileSync(new URL("../src/app/owner/page.tsx", import.meta.url), "utf8");

test("workspace root requires authentication and routes owners to the AI builder", () => {
  assert.match(dashboardPage, /getOwnerSession\(\)/);
  assert.match(dashboardPage, /if \(!session\) redirect\("\/sign-in"\)/);
  assert.match(dashboardPage, /redirect\("\/owner\/cms"\)/);
});


test("Pages status checks accept either Pages read or Pages write App grants but mint a read-scoped token", () => {
  assert.match(pagesRoute, /installation\.permissions\.pages !== "read" && installation\.permissions\.pages !== "write"/);
  assert.match(publisher, /permissions: \{ contents: "write" \}/);
  const pagesClient = readFileSync(new URL("../src/lib/github/pages.ts", import.meta.url), "utf8");
  assert.match(pagesClient, /permissions: \{ contents: "read", pages: "read" \}/);
  assert.doesNotMatch(pagesClient, /pages: "write"/);
});

const cms = readFileSync(new URL("../src/components/owner/cms/content-manager.tsx", import.meta.url), "utf8");

test("publishing branch conflicts provide safe, actionable recovery guidance", () => {
  assert.match(route, /No branch update was applied/);
  assert.match(route, /inspect recent commits on the publishing branch/);
  assert.match(client, /github_ref_conflict/);
  assert.match(client, /wait until no other publish is running/);
});

test("CMS keeps page structure under the AI studio and preserves the publishing flow", () => {
  assert.match(cms, /Ask the AI studio above to add pages, reorder sections/);
  assert.doesNotMatch(cms, /title="Pages"|title="Sections"/);
});

test("publisher safely recovers a first-ref creation race only after ownership verification", () => {
  assert.match(publisher, /function isReferenceAlreadyExists/);
  assert.match(publisher, /reference already exists\|already exists/i);
  assert.match(publisher, /if \(!isReferenceAlreadyExists\(error\)\) throw error/);
  assert.match(publisher, /const racedRef = await githubRequest\(refPath, token, refSchema\)/);
  assert.match(publisher, /verifyBranchOwnership\(\{ owner, repo, branch, token, portfolioId: input\.portfolioId \}\)/);
  assert.match(publisher, /const rebasedCommit = await createCommit\(racedRef\.object\.sha\)/);
  assert.match(publisher, /latestRef\.object\.sha !== racedRef\.object\.sha/);
  assert.match(publisher, /\{ sha: rebasedCommit\.sha, force: false \}/);
});

test("publisher retains GitHub's bounded API message internally for conflict classification", () => {
  assert.match(publisher, /apiMessage\?: string/);
  assert.match(publisher, /apiMessage = payload\.message\.slice\(0, 300\)/);
  assert.match(publisher, /githubError\.status === 409 \|\| githubError\.status === 422/);
  assert.doesNotMatch(publisher, /throw new Error\(.*apiMessage/);
});

test("publisher records the failed GitHub operation so unrelated 409s are not mislabeled as ref races", () => {
  assert.match(publisher, /operation\?: string/);
  assert.match(publisher, /error\.operation = `\$\{method\} \$\{path\}`/);
  assert.match(route, /operation\.includes\("\/git\/refs\/heads\/"\)/);
  assert.match(route, /code: "github_operation_conflict"/);
});

const preview = readFileSync(new URL("../src/components/owner/templates/template-preview.tsx", import.meta.url), "utf8");
test("portfolio preview supports page selection and responsive desktop and mobile viewports", () => {
  assert.match(preview, /Previewing the exact saved revision/);
  assert.match(preview, /<iframe/);
  assert.match(preview, /className=\\{\x60block w-full/);
  assert.match(preview, /aria-label="Preview viewport"/);
  assert.match(preview, /setViewport\("desktop"\)/);
  assert.match(preview, /setViewport\("mobile"\)/);
  assert.match(preview, /w-full max-w-\\[390px\\]/);
  assert.match(preview, /aria-label="Website pages"/);
});
