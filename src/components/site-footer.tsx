import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export async function SiteFooter() {
  return (
    <footer className="section-divider py-8">
      <div className="shell flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <Link href="/" className="flex items-center gap-2.5" aria-label="MorphFolio home">
          <span className="grid size-8 place-items-center rounded-lg bg-brand text-xs font-black text-white">M</span>
          <span className="text-sm font-bold tracking-[-.05em]">morphfolio<span className="text-brand">.</span></span>
        </Link>
        <p className="text-xs text-muted">© {new Date().getFullYear()} MorphFolio. A portfolio CMS for developers.</p>
        <nav aria-label="Legal and project links" className="flex flex-wrap items-center gap-4 text-xs text-muted">
          <Link href="/privacy" className="transition hover:text-brand">Privacy</Link>
          <Link href="/terms" className="transition hover:text-brand">Terms</Link>
          <a href="https://github.com/victorikaraoha23/morphfolio" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 transition hover:text-brand">GitHub <ArrowUpRight size={12} aria-hidden="true" /></a>
        </nav>
      </div>
    </footer>
  );
}
