import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const visualQa = await readFile(new URL("../src/lib/templates/portfolio-visual-qa.ts", import.meta.url), "utf8");
const worker = await readFile(new URL("../src/app/api/internal/portfolio-generation/worker/route.ts", import.meta.url), "utf8");
const config = await readFile(new URL("../next.config.ts", import.meta.url), "utf8");
const studio = await readFile(new URL("../src/components/owner/cms/portfolio-studio.tsx", import.meta.url), "utf8");
const statusRoute = await readFile(new URL("../src/app/api/owner/portfolio/generations/[jobId]/route.ts", import.meta.url), "utf8");

test("visual QA renders generated pages in bundled Chromium at desktop and mobile sizes", () => {
  assert.match(visualQa, /@sparticuz\/chromium/);
  assert.match(visualQa, /puppeteer-core/);
  assert.match(visualQa, /width: 1280, height: 800/);
  assert.match(visualQa, /width: 390, height: 844/);
  assert.match(visualQa, /page\.screenshot/);
  assert.match(visualQa, /finally\s*\{\s*await browser\?\.close/);
});

test("visual review sends screenshots to the configured primary model and returns actionable findings", () => {
  assert.match(visualQa, /getAnalysisModelId\(\)/);
  assert.match(visualQa, /type: "file"/);
  assert.match(visualQa, /correction: z\.string/);
  assert.match(visualQa, /"needs_repair"/);
});

test("browser QA blocks local and cloud metadata requests from portfolio assets", () => {
  assert.match(visualQa, /metadata\.google\.internal/);
  assert.match(visualQa, /node:dns\/promises/);
  assert.match(visualQa, /isPublicIpAddress/);
  assert.match(visualQa, /lookup\(host/);
  assert.match(visualQa, /localhost/);
  assert.match(visualQa, /a === 169 && b === 254/);
  assert.match(visualQa, /request\.abort\("blockedbyclient"\)/);
  assert.match(visualQa, /setJavaScriptEnabled\(false\)/);
  assert.match(visualQa, /request\.resourceType\(\) === "image"/);
});

test("generation runs visual QA after static validation and applies one bounded visual repair", () => {
  assert.match(worker, /inspectPortfolioVisually\(rendered\.files/);
  assert.match(worker, /visualQa\.status === "needs_repair"/);
  assert.match(worker, /visualRepairAttempted/);
  assert.match(worker, /repairPortfolioDesign\(/);
  assert.match(worker, /visual: visualQa/);
});

test("Vercel traces the bundled Chromium binary into serverless functions", () => {
  assert.match(config, /"@sparticuz\/chromium"/);
  assert.match(config, /outputFileTracingIncludes/);
  assert.match(config, /portfolio-generation\/worker/);
  assert.match(config, /chromium\/bin/);
});


test("Studio shows a dedicated visual review stage and reports the visual QA result", () => {
  assert.match(studio, /Viewing and refining the design/);
  assert.match(studio, /Visual review passed/);
  assert.match(studio, /Visual review unavailable/);
  assert.match(statusRoute, /visual: checkpoint\.renderQa\.visual/);
});
