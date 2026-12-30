import "server-only";

import chromium from "@sparticuz/chromium";
import puppeteer from "puppeteer-core";
import { generateText } from "ai";
import { z } from "zod";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { parseJsonObjectResponse } from "@/lib/ai/parse-json-output.mjs";
import { getAnalysisModelId } from "@/lib/ai/openrouter";

const visualReviewSchema = z.object({
  score: z.number().int().min(0).max(100),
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
  summary?: string;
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
  return visualReviewSchema.parse(parseJsonObjectResponse(text));
}

/**
 * Renders the actual static HTML output in headless Chromium and asks the
 * configured primary model to critique screenshots. This stage is deliberately
 * non-fatal: infrastructure or vision-provider failure must not discard a
 * valid generated portfolio, but it must never be reported as visually passed.
 */
export async function inspectPortfolioVisually(
  files: Record<string, string>,
  options: { timeoutMs?: number } = {}
): Promise<VisualPortfolioQa> {
  const pages = Object.entries(files)
    .filter(([name, html]) => name.endsWith(".html") && typeof html === "string" && html.length > 200)
    .sort(([a], [b]) => a.localeCompare(b));

  if (!pages.length || !files["index.html"]) {
    return { status: "unavailable", findings: [], pagesCaptured: [], browserErrors: [], reason: "rendered_pages_missing" };
  }

  let browser: Awaited<ReturnType<typeof puppeteer.launch>> | null = null;
  const screenshots: Array<{ page: string; viewport: string; image: Uint8Array }> = [];
  const browserErrors: string[] = [];
  const dnsCache = new Map<string, Promise<boolean>>();

  try {
    browser = await puppeteer.launch({
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: true,
      defaultViewport: { width: 1280, height: 800, deviceScaleFactor: 1 }
    });

    for (const [filename, html] of pages.slice(0, 5)) {
      const page = await browser.newPage();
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
      await page.setContent(html, { waitUntil: "domcontentloaded", timeout: 10_000 });
      await page.evaluate(async () => {
        await document.fonts?.ready;
        await Promise.all(Array.from(document.images).map((image) => image.decode().catch(() => undefined)));
        return true;
      }).catch(() => undefined);
      const desktop = await page.screenshot({ type: "jpeg", quality: 55, fullPage: false });
      screenshots.push({ page: filename, viewport: "desktop 1280x800", image: new Uint8Array(desktop) });

      if (filename === "index.html") {
        await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
        await new Promise((resolve) => setTimeout(resolve, 150));
        const mobile = await page.screenshot({ type: "jpeg", quality: 55, fullPage: false });
        screenshots.push({ page: filename, viewport: "mobile 390x844", image: new Uint8Array(mobile) });
      }
      await page.close();
    }

    const content = [
      {
        type: "text" as const,
        text: [
          "You are MorphFolio's independent senior visual QA reviewer. Inspect the supplied screenshots of a generated professional portfolio website.",
          "Judge the rendered pixels, not the source code. Be exacting but fair. Look for weak visual hierarchy, generic or repetitive composition, poor typography, awkward whitespace, cramped spacing, low contrast, broken/missing imagery, inconsistent styling, unclear navigation, poor first-screen impact, mobile overflow or unusable mobile composition.",
          "Do not request personal information or invent content. Do not flag intentional minimalism or unusual art direction merely because it is unconventional. Prioritize defects that materially reduce professional quality.",
          "For every finding, name the affected page and provide one concrete correction the implementation agent can apply. Do not give vague advice.",
          "Return JSON only: {score: integer 0-100, summary: string, findings: [{severity: critical|major|minor, page: filename, issue: string, correction: string}]}.",
          "A score below 75 requires at least one actionable finding. A score of 75 or higher should have no critical or major findings.",
          "Browser console/runtime errors (may indicate broken behavior or missing assets):",
          JSON.stringify(browserErrors),
          "Screenshots:",
          ...screenshots.map((item) => item.page + " — " + item.viewport)
        ].join("\n")
      },
      ...screenshots.map((item) => ({ type: "file" as const, data: item.image, mediaType: "image/jpeg" }))
    ];

    const result = await generateText({
      model: getAnalysisModelId(),
      providerOptions: { gateway: { sort: "tps", sessionAffinity: false } },
      messages: [{ role: "user", content }],
      temperature: 0.1,
      maxOutputTokens: 1_400,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(options.timeoutMs ?? 18_000)
    });
    const review = parseReview(result.text);
    const hasBlockingFindings = review.findings.some((item) => item.severity === "critical" || item.severity === "major");
    return {
      status: review.score >= 75 && !hasBlockingFindings ? "passed" : "needs_repair",
      score: review.score,
      summary: review.summary,
      findings: review.findings,
      pagesCaptured: screenshots.map((item) => item.page + ":" + item.viewport),
      browserErrors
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
      reason: error instanceof Error && error.name === "TimeoutError" ? "visual_review_timeout" : "browser_or_vision_unavailable"
    };
  } finally {
    await browser?.close().catch(() => undefined);
  }
}
