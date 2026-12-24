"use client";

import { useState } from "react";
import { Monitor, Smartphone, Tablet } from "lucide-react";

type Viewport = "desktop" | "tablet" | "mobile";

export function TemplatePreview({ html, revisionNumber }: { html: string; revisionNumber: number }) {
  const [viewport, setViewport] = useState<Viewport>("mobile");
  const width = viewport === "desktop" ? "1280px" : viewport === "tablet" ? "768px" : "390px";
  return (
    <section className="surface-card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line p-4 sm:px-5">
        <div><p className="text-sm font-bold">Your portfolio website</p><p className="mt-1 text-xs text-muted">{viewport[0].toUpperCase() + viewport.slice(1)} preview · saved revision {revisionNumber}</p></div>
        <div className="flex items-center gap-1 rounded-full border border-line bg-background p-1" aria-label="Preview viewport">
          <button type="button" aria-pressed={viewport === "desktop"} onClick={() => setViewport("desktop")} className={viewport === "desktop" ? "rounded-full bg-surface px-3 py-2 text-xs font-semibold shadow-sm" : "rounded-full px-3 py-2 text-xs text-muted"}><Monitor size={14} className="inline" /> <span className="hidden sm:inline">Desktop</span></button>
          <button type="button" aria-pressed={viewport === "tablet"} onClick={() => setViewport("tablet")} className={viewport === "tablet" ? "rounded-full bg-surface px-3 py-2 text-xs font-semibold shadow-sm" : "rounded-full px-3 py-2 text-xs text-muted"}><Tablet size={14} className="inline" /> <span className="hidden sm:inline">Tablet</span></button>
          <button type="button" aria-pressed={viewport === "mobile"} onClick={() => setViewport("mobile")} className={viewport === "mobile" ? "rounded-full bg-surface px-3 py-2 text-xs font-semibold shadow-sm" : "rounded-full px-3 py-2 text-xs text-muted"}><Smartphone size={14} className="inline" /> <span className="hidden sm:inline">Mobile</span></button>
        </div>
      </div>
      <div className="overflow-x-auto bg-[#e9e7e2] p-3 sm:p-5">
        <div className="mx-auto overflow-hidden rounded-xl border border-[#d7d4ce] bg-white shadow-xl transition-[width] duration-300" style={{ width, maxWidth: "none" }}>
          <iframe title="Portfolio website preview" srcDoc={html} sandbox="" loading="eager" className="block h-[760px] w-full border-0 bg-white" />
        </div>
      </div>
      <p className="border-t border-line px-4 py-3 text-[11px] leading-5 text-muted">This is a static preview of the saved snapshot. External links are sandboxed. Configure and publish your site from the Publishing section.</p>
    </section>
  );
}
