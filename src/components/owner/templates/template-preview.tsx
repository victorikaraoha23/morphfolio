"use client";

import { useState } from "react";
import { Monitor, Smartphone } from "lucide-react";

type PreviewPage = { slug: string; title: string; html: string };

export function TemplatePreview({ pages, revisionNumber }: { pages: PreviewPage[]; revisionNumber: number }) {
  const [activeSlug, setActiveSlug] = useState(pages[0]?.slug ?? "home");
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const current = pages.find((page) => page.slug === activeSlug) ?? pages[0];
  if (!current) return null;

  return (
    <section className="surface-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 sm:px-5">
        <div><p className="text-sm font-bold">{current.title}</p><p className="mt-1 text-xs text-muted">Saved revision {revisionNumber} · {pages.length} {pages.length === 1 ? "page" : "pages"}</p></div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-line bg-panel p-1" aria-label="Preview viewport">
            <button type="button" onClick={() => setViewport("desktop")} aria-pressed={viewport === "desktop"} className={`flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-[10px] font-semibold ${viewport === "desktop" ? "bg-background text-foreground shadow-sm" : "text-muted"}`}><Monitor size={13} /> Desktop</button>
            <button type="button" onClick={() => setViewport("mobile")} aria-pressed={viewport === "mobile"} className={`flex min-h-8 items-center gap-1.5 rounded-md px-2.5 text-[10px] font-semibold ${viewport === "mobile" ? "bg-background text-foreground shadow-sm" : "text-muted"}`}><Smartphone size={13} /> Mobile</button>
          </div>
        </div>
      </div>
      {pages.length > 1 ? <nav aria-label="Website pages" className="flex gap-1 overflow-x-auto border-b border-line px-3 py-2 sm:px-4">
        {pages.map((page) => <button key={page.slug} type="button" onClick={() => setActiveSlug(page.slug)} aria-pressed={current.slug === page.slug} className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${current.slug === page.slug ? "bg-brand/10 text-brand" : "text-muted hover:bg-panel hover:text-foreground"}`}>{page.title}</button>)}
      </nav> : null}
      <div className="bg-[#e9e7e2] p-3 sm:p-5 lg:p-7">
        <div className={`mx-auto overflow-hidden rounded-xl border border-[#d7d4ce] bg-white shadow-xl transition-[width] duration-300 ${viewport === "mobile" ? "w-full max-w-[390px]" : "w-full"}`}>
          <iframe key={`${current.slug}-${viewport}`} title={`${current.title} portfolio page preview`} srcDoc={current.html} sandbox="" loading="eager" className={`block w-full border-0 bg-white ${viewport === "mobile" ? "h-[780px]" : "h-[760px] sm:h-[900px]"}`} />
        </div>
      </div>
      <p className="border-t border-line px-4 py-3 text-[11px] leading-5 text-muted">Previewing the exact saved revision. Switch pages and viewport sizes to inspect the complete website. Scripts are not executed in this isolated preview.</p>
    </section>
  );
}
