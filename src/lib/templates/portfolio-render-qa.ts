export type PortfolioRenderQaResult = {
  status: "passed" | "failed";
  static: { status: "passed" | "failed"; checks: Array<{ name: string; status: "passed" | "failed"; detail?: string }> };
  browser: { status: "not_run" | "unavailable" };
};

type RenderedFiles = Record<string, string>;

/**
 * Cheap, deterministic checks over the exact HTML files produced by the
 * production renderer. This is deliberately not described as browser QA:
 * browser execution belongs in the Playwright test suite, not a serverless
 * generation worker where Chromium is not guaranteed to exist.
 */
export function inspectRenderedPortfolio(files: RenderedFiles, expectedPageCount: number): PortfolioRenderQaResult {
  const checks: PortfolioRenderQaResult["static"]["checks"] = [];
  const htmlEntries = Object.entries(files).filter(([name]) => name.endsWith(".html"));
  const add = (name: string, passed: boolean, detail?: string) => {
    checks.push({ name, status: passed ? "passed" : "failed", ...(detail ? { detail } : {}) });
  };

  add("page_count", htmlEntries.length === expectedPageCount,
    `Expected ${expectedPageCount} HTML pages; rendered ${htmlEntries.length}.`);
  add("home_page", typeof files["index.html"] === "string", "A static portfolio must include index.html.");

  const availablePages = new Set(htmlEntries.map(([name]) => name));
  for (const [filename, html] of htmlEntries) {
    const prefix = `page:${filename}:`;
    add(`${prefix}document_shell`, /<!doctype\s+html/i.test(html) && /<html\b[^>]*\blang=["'][^"']+["']/i.test(html));
    add(`${prefix}title`, /<title>\s*[^<\s][\s\S]*?<\/title>/i.test(html));
    add(`${prefix}description`, /<meta\s+name=["']description["']\s+content=["'][^"']+["']/i.test(html));
    add(`${prefix}viewport`, /<meta\s+name=["']viewport["']\s+content=/i.test(html));
    add(`${prefix}main_landmark`, /<main\b/i.test(html));
    add(`${prefix}images_have_alt`, !/<img\b(?![^>]*\balt\s*=)[^>]*>/i.test(html));

    const brokenLinks: string[] = [];
    for (const match of html.matchAll(/\bhref\s*=\s*(["'])(.*?)\1/gi)) {
      const href = match[2]?.trim();
      if (!href || href.startsWith("#") || /^(?:https?:|mailto:|tel:|\/\/|data:)/i.test(href)) continue;
      const path = href.split(/[?#]/, 1)[0];
      if (!path || path === "." || path === "./") continue;
      const normalized = path.replace(/^\.\//, "");
      if (!availablePages.has(normalized)) brokenLinks.push(href);
    }
    add(`${prefix}internal_links`, brokenLinks.length === 0,
      brokenLinks.length ? `Unresolved internal links: ${brokenLinks.slice(0, 5).join(", ")}` : undefined);
  }

  const failed = checks.some((check) => check.status === "failed");
  return {
    status: failed ? "failed" : "passed",
    static: { status: failed ? "failed" : "passed", checks },
    browser: { status: "not_run" }
  };
}
