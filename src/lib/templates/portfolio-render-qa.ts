import { decodeHTMLAttribute } from "entities";

export type PortfolioRenderQaResult = {
  status: "passed" | "failed";
  static: { status: "passed" | "failed"; checks: Array<{ name: string; status: "passed" | "failed"; detail?: string }> };
  browser: { status: "not_run" | "unavailable" | "passed" | "needs_repair" };
};

type RenderedFiles = Record<string, string>;

function decodePath(value: string) {
  try { return decodeURIComponent(value); } catch { return value; }
}

/** Cheap deterministic checks over the exact HTML files from the production renderer.
 * Pixel-level rendering and AI visual critique are handled by portfolio-visual-qa.ts.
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
  const pageIds = new Map(htmlEntries.map(([name, html]) => [
    name,
    new Set([...html.matchAll(/(?:^|\s)id\s*=\s*(["'])(.*?)\1/gi)].map((match) => decodeHTMLAttribute(match[2])))
  ]));

  for (const [filename, html] of htmlEntries) {
    const prefix = `page:${filename}:`;
    add(`${prefix}document_shell`, /<!doctype\s+html/i.test(html) && /<html\b[^>]*\blang=["'][^"']+["']/i.test(html));
    add(`${prefix}title`, /<title>\s*[^<\s][\s\S]*?<\/title>/i.test(html));
    add(`${prefix}description`, /<meta\s+name=["']description["']\s+content=["'][^"']+["']/i.test(html));
    add(`${prefix}viewport`, /<meta\s+name=["']viewport["']\s+content=/i.test(html));
    add(`${prefix}main_landmark`, /<main\b/i.test(html));
    add(`${prefix}images_have_alt`, !/<img\b(?![^>]*\balt\s*=)[^>]*>/i.test(html));

    const brokenLinks: string[] = [];
    const unnamedLinks: string[] = [];
    for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
      const attributes = match[1] ?? "";
      const body = match[2] ?? "";
      const hrefMatch = attributes.match(/\bhref\s*=\s*(["'])(.*?)\1/i);
      if (!hrefMatch) continue; // An anchor without href is not an interactive link.
      const ariaLabel = attributes.match(/\baria-label\s*=\s*(["'])(.*?)\1/i)?.[2]?.trim();
      const hasAccessibleContent = Boolean(body.replace(/<[^>]*>/g, "").replace(/&nbsp;|&#160;/gi, " ").trim())
        || /<img\b[^>]*\balt=["'][^"']+/.test(body)
        || /<svg\b[^>]*\b(?:aria-label|role=["']img["'])/i.test(body)
        || Boolean(ariaLabel);
      if (!hasAccessibleContent) unnamedLinks.push(hrefMatch?.[2] ?? "(missing href)");
      const href = decodeHTMLAttribute(hrefMatch[2]?.trim() ?? "");
      if (!href || href === "#" || href.endsWith("#")) {
        brokenLinks.push(href || "(empty href)");
        continue;
      }
      if (/^(?:https?:|mailto:|tel:|\/\/|data:|javascript:)/i.test(href)) continue;

      const [rawPath, rawFragment] = href.split("#", 2);
      const [pathPart] = (rawPath ?? "").split("?", 1);
      const path = decodePath(pathPart || filename);
      const rootRelative = pathPart.startsWith("/");
      const normalized = path.replace(/^\/+/, "").replace(/^(?:\.\/)+/, "");
      const targetFile = normalized === "." || normalized === ""
        ? (rootRelative ? "index.html" : filename)
        : normalized;
      if (!availablePages.has(targetFile)) {
        brokenLinks.push(href);
        continue;
      }
      if (rawFragment) {
        const fragment = decodePath(rawFragment);
        if (!pageIds.get(targetFile)?.has(fragment)) brokenLinks.push(href);
      }
    }
    add(`${prefix}internal_links`, brokenLinks.length === 0,
      brokenLinks.length ? `Unresolved, empty or placeholder links: ${brokenLinks.slice(0, 8).join(", ")}` : undefined);
    add(`${prefix}named_links`, unnamedLinks.length === 0,
      unnamedLinks.length ? `Links without accessible names: ${unnamedLinks.slice(0, 8).join(", ")}` : undefined);
  }

  const failed = checks.some((check) => check.status === "failed");
  return {
    status: failed ? "failed" : "passed",
    static: { status: failed ? "failed" : "passed", checks },
    browser: { status: "not_run" }
  };
}
