import "server-only";

import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import { generateText } from "ai";
import { z } from "zod";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { parseJsonObjectResponse } from "@/lib/ai/parse-json-output.mjs";
import { getAnalysisModelId } from "@/lib/ai/openrouter";
import { getSafeAiErrorCode } from "@/lib/ai/error-code.mjs";
import { normalizeVisualReviewCandidate } from "./normalize-visual-review.mjs";

const visualReviewSchema = z.object({
  scores: z.object({
    artDirection: z.number().int().min(0).max(100),
    visualHierarchy: z.number().int().min(0).max(100),
    typography: z.number().int().min(0).max(100),
    responsiveDesign: z.number().int().min(0).max(100),
    contentPresentation: z.number().int().min(0).max(100),
    accessibility: z.number().int().min(0).max(100)
  }),
  summary: z.string().max(500),
  findings: z.array(z.object({
    severity: z.enum(["critical", "major", "minor"]),
    page: z.string().max(80),
    issue: z.string().max(240),
    correction: z.string().max(360)
  })).max(12)
});

export type VisualPortfolioQa = {
  status: "passed" | "needs_repair" | "unavailable";
  score?: number;
  scores?: z.infer<typeof visualReviewSchema>["scores"];
  summary?: string;
  browserDiagnostics?: Array<{ page: string; viewport: string; width: number; contentWidth: number; height: number; horizontalOverflow: boolean; brokenImages: number; missingAlt: number; emptyLinks: number; invalidLinks: number }>;
  findings: Array<z.infer<typeof visualReviewSchema>["findings"][number]>;
  pagesCaptured: string[];
  browserErrors: string[];
  reason?: string;
};

function isPublicIpAddress(address: string) {
  const family = isIP(address);
  if (family === 4) {
    const [a, b] = address.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && (b === 0 || b === 2 || b === 168)) return false;
    if (a === 198 && (b === 18 || b === 19 || b === 51)) return false;
    if (a === 203 && b === 0) return false;
    return true;
  }
  if (family === 6) {
    const normalized = address.toLowerCase();
    if (normalized === "::" || normalized === "::1" || normalized.startsWith("::ffff:")) return false;
    const first = Number.parseInt(normalized.split(":")[0] || "0", 16);
    // Only global-unicast 2000::/3 is eligible; exclude documentation space.
    return first >= 0x2000 && first <= 0x3fff && !normalized.startsWith("2001:db8:");
  }
  return false;
}

async function isAllowedImageRequest(value: string, dnsCache: Map<string, Promise<boolean>>) {
  try {
    const url = new URL(value);
    if (url.protocol === "data:" || url.protocol === "blob:") return true;
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
    if (host === "localhost" || host.endsWith(".localhost") || host === "metadata.google.internal"
      || host === "metadata" || host === "instance-data") return false;
    const cached = dnsCache.get(host);
    if (cached) return cached;
    const check = (async () => {
      try {
        let timeout: ReturnType<typeof setTimeout> | undefined;
        try {
          const addresses = await Promise.race([
            lookup(host, { all: true, verbatim: true }),
            new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error("dns_timeout")), 1_500); })
          ]);
          return addresses.length > 0 && addresses.every((item) => isPublicIpAddress(item.address));
        } finally {
          if (timeout) clearTimeout(timeout);
        }
      } catch {
        return false;
      }
    })();
    dnsCache.set(host, check);
    return check;
  } catch {
    return false;
  }
}

function parseReview(text: string) {
  return visualReviewSchema.parse(normalizeVisualReviewCandidate(parseJsonObjectResponse(text)));
}

/**
 * Renders the actual static HTML output in headless Chromium and asks the
 * configured primary model to critique screenshots. This stage is deliberately
 * required quality gate: infrastructure or vision-provider failure is reported
 * as unavailable and the worker must not mark the generation ready.
 */
function remainingBudgetMs(deadlineAtMs: number) {
  const remaining = deadlineAtMs - Date.now();
  if (remaining <= 0) {
    const error = new Error("The visual review deadline was exceeded.");
    error.name = "TimeoutError";
    throw error;
  }
  return remaining;
}

async function withinDeadline<T>(operation: Promise<T>, deadlineAtMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          const error = new Error("The visual review deadline was exceeded.");
          error.name = "TimeoutError";
          reject(error);
        }, remainingBudgetMs(deadlineAtMs));
      })
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function inspectPortfolioVisually(
  files: Record<string, string>,
  options: { timeoutMs?: number; deadlineAtMs?: number } = {}
): Promise<VisualPortfolioQa> {
  const deadlineAtMs = options.deadlineAtMs ?? Date.now() + (options.timeoutMs ?? 20_000);
  const pages = Object.entries(files)
    .filter(([name, html]) => name.endsWith(".html") && typeof html === "string" && html.length > 200)
    .sort(([a], [b]) => a.localeCompare(b));

  if (!pages.length || !files["index.html"]) {
    return { status: "unavailable", findings: [], pagesCaptured: [], browserErrors: [], reason: "rendered_pages_missing" };
  }

  let browser: Awaited<ReturnType<typeof puppeteer.launch>> | null = null;
  const screenshots: Array<{ page: string; viewport: string; image: Uint8Array }> = [];
  const browserErrors: string[] = [];
  const browserDiagnostics: NonNullable<VisualPortfolioQa["browserDiagnostics"]> = [];
  const dnsCache = new Map<string, Promise<boolean>>();

  try {
    const executablePath = await withinDeadline(chromium.executablePath(), deadlineAtMs);
    browser = await withinDeadline(puppeteer.launch({
      args: chromium.args,
      executablePath,
      headless: true,
      timeout: Math.min(8_000, remainingBudgetMs(deadlineAtMs)),
      defaultViewport: { width: 1280, height: 800, deviceScaleFactor: 1 }
    }), deadlineAtMs);

    for (const [filename, html] of pages.slice(0, 5)) {
      const page = await withinDeadline(browser.newPage(), deadlineAtMs);
      page.setDefaultNavigationTimeout(10_000);
      page.setDefaultTimeout(5_000);
      page.on("console", (message) => {
        if (message.type() === "error" && browserErrors.length < 20) {
          browserErrors.push(filename + ": " + message.text().slice(0, 180));
        }
      });
      page.on("pageerror", (error) => {
        if (browserErrors.length < 20) browserErrors.push(filename + ": " + String(error).slice(0, 180));
      });
      // Render static markup only: never execute generated or embedded scripts.
      await page.setJavaScriptEnabled(false);
      await page.setRequestInterception(true);
      page.on("request", (request) => {
        void (async () => {
          const isImage = request.resourceType() === "image";
          if (isImage && await isAllowedImageRequest(request.url(), dnsCache)) await request.continue();
          else await request.abort("blockedbyclient");
        })().catch(() => request.abort("blockedbyclient").catch(() => undefined));
      });
      await withinDeadline(page.setContent(html, {
        waitUntil: "domcontentloaded",
        timeout: Math.min(10_000, remainingBudgetMs(deadlineAtMs))
      }), deadlineAtMs);
      await withinDeadline(page.evaluate(async () => {
        await Promise.race([
          document.fonts?.ready,
          new Promise((resolve) => setTimeout(resolve, 1_000))
        ]);
        for (const image of Array.from(document.images)) image.loading = "eager";
        await Promise.race([
          Promise.all(Array.from(document.images).map((image) => image.decode().catch(() => undefined))),
          new Promise((resolve) => setTimeout(resolve, 2_500))
        ]);
        return true;
      }), deadlineAtMs).catch((error) => {
        if (error instanceof Error && error.name === "TimeoutError") throw error;
      });
      const collectDiagnostics = async (viewport: string) => {
        const metrics = await page.evaluate(() => ({
          width: window.innerWidth,
          contentWidth: document.documentElement.scrollWidth,
          height: document.documentElement.scrollHeight,
          horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth + 2,
          brokenImages: Array.from(document.images).filter((image) => !image.complete || image.naturalWidth === 0).length,
          missingAlt: Array.from(document.images).filter((image) => !image.hasAttribute("alt")).length,
          emptyLinks: Array.from(document.querySelectorAll("a[href]")).filter((link) => !link.textContent?.trim() && !link.querySelector("img[alt],svg[aria-label], [aria-label]")).length,
          invalidLinks: Array.from(document.querySelectorAll("a[href]")).filter((link) => {
            const href = link.getAttribute("href")?.trim() ?? "";
            if (!href || href === "#" || href.endsWith("#")) return true;
            if (href.startsWith("#")) {
              try { return !document.getElementById(decodeURIComponent(href.slice(1))); } catch { return true; }
            }
            return false;
          }).length
        }));
        browserDiagnostics.push({ page: filename, viewport, ...metrics });
      };
      await withinDeadline(collectDiagnostics("desktop 1280x800"), deadlineAtMs);
      const desktopHeight = await withinDeadline(page.evaluate(() => Math.min(document.documentElement.scrollHeight, 5_000)), deadlineAtMs);
      const desktop = await withinDeadline(page.screenshot({ type: "jpeg", quality: 45, clip: { x: 0, y: 0, width: 1280, height: Math.max(1, desktopHeight) }, captureBeyondViewport: true }), deadlineAtMs);
      screenshots.push({ page: filename, viewport: "desktop 1280x800", image: new Uint8Array(desktop) });

      if (filename === "index.html") {
        await withinDeadline(page.setViewport({ width: 768, height: 1024, deviceScaleFactor: 1 }), deadlineAtMs);
        await withinDeadline(new Promise((resolve) => setTimeout(resolve, 100)), deadlineAtMs);
        await withinDeadline(collectDiagnostics("tablet 768x1024"), deadlineAtMs);
        const tabletHeight = await withinDeadline(page.evaluate(() => Math.min(document.documentElement.scrollHeight, 5_000)), deadlineAtMs);
        const tablet = await withinDeadline(page.screenshot({ type: "jpeg", quality: 45, clip: { x: 0, y: 0, width: 768, height: Math.max(1, tabletHeight) }, captureBeyondViewport: true }), deadlineAtMs);
        screenshots.push({ page: filename, viewport: "tablet 768x1024", image: new Uint8Array(tablet) });

        await withinDeadline(page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 }), deadlineAtMs);
        await withinDeadline(new Promise((resolve) => setTimeout(resolve, 150)), deadlineAtMs);
        await withinDeadline(collectDiagnostics("mobile 390x844"), deadlineAtMs);
        const mobileHeight = await withinDeadline(page.evaluate(() => Math.min(document.documentElement.scrollHeight, 5_000)), deadlineAtMs);
        const mobile = await withinDeadline(page.screenshot({ type: "jpeg", quality: 45, clip: { x: 0, y: 0, width: 390, height: Math.max(1, mobileHeight) }, captureBeyondViewport: true }), deadlineAtMs);
        screenshots.push({ page: filename, viewport: "mobile 390x844", image: new Uint8Array(mobile) });
      }
      await withinDeadline(page.close(), deadlineAtMs);
    }

    const content = [
      {
        type: "text" as const,
        text: [
          "You are MorphFolio's independent senior visual QA reviewer. Inspect the supplied screenshots of a generated professional portfolio website.",
          "Judge the rendered pixels, not the source code. Review every supplied page and desktop, tablet and mobile evidence. Evaluate distinctiveness and fit of art direction, visual hierarchy and composition, typography and readability, responsive behavior, content/project presentation, and accessibility/readability.",
          "Score each dimension independently from 0-100. 90-100 is exceptional and deliberate; 80-89 is strong and professional; 70-79 is usable but has visible weaknesses; 50-69 is generic or inconsistent; below 50 is materially poor. Do not inflate scores. The overall score should reflect the weakest important dimensions, not just an average.",
          "Look for generic/repetitive composition, weak first-screen impact, poor type scale, awkward whitespace, cramped spacing, low contrast, broken imagery, inconsistent visual language, unclear navigation, mobile overflow, tiny tap targets and unreadable mobile composition. Treat objective browser diagnostics as evidence and explicitly address horizontal overflow, broken images and inaccessible links.",
          "Do not request personal information or invent content. Do not penalize intentional minimalism or unconventional art direction merely for being unusual. Prioritize defects that materially reduce professional quality.",
          "For every finding, name the affected page and provide one concrete correction the implementation agent can apply. Do not give vague advice. Include all critical and major issues; limit minor issues to the most useful ones.",
          "Return JSON only: {scores: {artDirection: integer, visualHierarchy: integer, typography: integer, responsiveDesign: integer, contentPresentation: integer, accessibility: integer}, summary: string (maximum 500 characters), findings: [{severity: critical|major|minor, page: filename (maximum 80 characters), issue: string (maximum 240 characters), correction: string (maximum 360 characters)}]}. Return no more than 12 findings. Keep the summary concise and prioritize critical and major findings. All six scores must be integers from 0 to 100.",
          "MorphFolio calculates the overall score deterministically: artDirection 25%, visualHierarchy 20%, typography 15%, responsiveDesign 15%, contentPresentation 15%, accessibility 10%. Any dimension below 70 requires at least one actionable finding. A passing review requires weighted overall score >=80, every dimension >=70, and no critical or major findings.",
          "Objective browser diagnostics (dimensions, horizontal overflow, failed images, missing alt text and empty links):",
          JSON.stringify(browserDiagnostics),
          "Browser console/runtime errors (may indicate broken behavior or missing assets):",
          JSON.stringify(browserErrors),
          "Screenshots:",
          ...screenshots.map((item) => item.page + " — " + item.viewport)
        ].join("\n")
      },
      ...screenshots.map((item) => ({ type: "file" as const, data: item.image, mediaType: "image/jpeg" }))
    ];

    // The configured DeepSeek generation fallback is text-only, so it cannot
    // review screenshots. Keep generation routing untouched and use a dedicated
    // low-cost vision model only when the configured primary visual reviewer fails.
    const models = Array.from(new Set([getAnalysisModelId(), "google/gemini-2.5-flash-lite"]));
    const perAttemptTimeoutMs = (attemptsRemaining: number) => Math.max(
      1,
      Math.floor(remainingBudgetMs(deadlineAtMs) / Math.max(1, attemptsRemaining))
    );
    let review: z.infer<typeof visualReviewSchema> | undefined;
    let lastModelError: unknown;
    for (const [index, model] of models.entries()) {
      const attemptStartedAt = Date.now();
      try {
        const result = await generateText({
          model,
          providerOptions: { gateway: { sort: "tps", sessionAffinity: false } },
          messages: [{ role: "user", content }],
          temperature: 0.1,
          maxOutputTokens: 1_400,
          maxRetries: 0,
          abortSignal: AbortSignal.timeout(perAttemptTimeoutMs(models.length - index))
        });
        // Treat malformed output as a failed attempt too, allowing the
        // vision-capable fallback to recover from structured-output failures.
        review = parseReview(result.text);
        console.info("[portfolio-visual-qa] model_review_succeeded", {
          attempt: index + 1,
          model,
          durationMs: Date.now() - attemptStartedAt,
          inputTokens: result.usage?.inputTokens ?? null,
          outputTokens: result.usage?.outputTokens ?? null,
          outputChars: result.text.length
        });
        break;
      } catch (error) {
        lastModelError = error;
        console.warn("[portfolio-visual-qa] model_review_attempt_failed", {
          attempt: index + 1,
          model,
          errorCode: getSafeAiErrorCode(error),
          errorName: error instanceof Error ? error.name : "UnknownError",
          durationMs: Date.now() - attemptStartedAt
        });
      }
    }
    if (!review) throw lastModelError ?? new Error("visual_review_models_unavailable");
    const score = Math.round(
      review.scores.artDirection * 0.25
      + review.scores.visualHierarchy * 0.20
      + review.scores.typography * 0.15
      + review.scores.responsiveDesign * 0.15
      + review.scores.contentPresentation * 0.15
      + review.scores.accessibility * 0.10
    );
    const hasBlockingFindings = review.findings.some((item) => item.severity === "critical" || item.severity === "major");
    const weakDimension = Object.values(review.scores).some((dimensionScore) => dimensionScore < 70);
    const objectiveFailure = browserDiagnostics.some((item) => item.horizontalOverflow || item.brokenImages > 0 || item.missingAlt > 0 || item.emptyLinks > 0 || item.invalidLinks > 0);
    const status = score >= 80 && !weakDimension && !hasBlockingFindings && !objectiveFailure ? "passed" : "needs_repair";
    const objectiveFindings = browserDiagnostics.flatMap((item) => [
      ...(item.horizontalOverflow ? [{ severity: "major" as const, page: item.page, issue: `${item.viewport} has horizontal overflow (${item.contentWidth}px content in ${item.width}px viewport).`, correction: "Fix the overflowing element or layout constraint at this viewport without shrinking readable type or hiding content." }] : []),
      ...(item.brokenImages ? [{ severity: "major" as const, page: item.page, issue: `${item.brokenImages} image(s) failed to load at ${item.viewport}.`, correction: "Replace invalid image sources with verified public HTTPS assets or remove the broken image slot." }] : []),
      ...(item.missingAlt ? [{ severity: "major" as const, page: item.page, issue: item.missingAlt + " image(s) are missing alternative text at " + item.viewport + ".", correction: "Add concise, meaningful alt text to informative images; use empty alt text only for decorative images." }] : []),
      ...(item.emptyLinks ? [{ severity: "major" as const, page: item.page, issue: `${item.emptyLinks} link(s) have no accessible name at ${item.viewport}.`, correction: "Give every link meaningful visible text or a programmatic accessible name." }] : []),
      ...(item.invalidLinks ? [{ severity: "major" as const, page: item.page, issue: `${item.invalidLinks} link(s) are empty, placeholders or point to missing page sections at ${item.viewport}.`, correction: "Replace placeholder links with real destinations and ensure every internal fragment points to an existing element." }] : [])
    ]);
    const findings = [...review.findings];
    for (const finding of objectiveFindings) {
      if (!findings.some((existing) => existing.page === finding.page && existing.issue === finding.issue)) findings.push(finding);
    }
    if (status === "needs_repair" && findings.length === 0) {
      const [weakestDimension, weakestScore] = Object.entries(review.scores)
        .sort((left, right) => left[1] - right[1])[0] ?? ["visual quality", score];
      const scoreFailure = score < 80;
      findings.push({
        severity: "major",
        page: pages[0]?.[0] ?? "index.html",
        issue: scoreFailure
          ? `The overall portfolio score is ${score}/100, below the required 80, with no specific defect supplied by the reviewer. The weakest dimension is ${weakestDimension} at ${weakestScore}/100.`
          : `The ${weakestDimension} dimension scored ${weakestScore}/100, below the required 70, with no specific defect supplied by the reviewer.`,
        correction: `Inspect the rendered screenshots and make a material, portfolio-specific improvement to ${weakestDimension}. Improve hierarchy and composition rather than adding decorative effects or rewriting unrelated content.`
      });
    }
    return {
      status: status === "passed" ? "passed" : "needs_repair",
      score,
      scores: review.scores,
      summary: review.summary,
      findings: findings.slice(0, 12),
      pagesCaptured: screenshots.map((item) => item.page + ":" + item.viewport),
      browserErrors,
      browserDiagnostics
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown_visual_qa_error";
    console.error("[portfolio-visual-qa] unavailable", {
      name: error instanceof Error ? error.name : "UnknownError",
      message: message.slice(0, 180)
    });
    return {
      status: "unavailable",
      findings: [],
      pagesCaptured: screenshots.map((item) => item.page + ":" + item.viewport),
      browserErrors,
      browserDiagnostics,
      reason: error instanceof Error && error.name === "TimeoutError" ? "visual_review_timeout" : "browser_or_vision_unavailable"
    };
  } finally {
    if (browser) {
      // Cleanup is bounded independently so a stalled Chromium close cannot
      // consume the worker's remaining execution window.
      let closeTimer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        browser.close().catch(() => undefined),
        new Promise((resolve) => { closeTimer = setTimeout(resolve, 1_000); })
      ]);
      if (closeTimer) clearTimeout(closeTimer);
    }
  }
}
