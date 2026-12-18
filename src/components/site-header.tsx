import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { ThemeToggle } from "@/components/theme-toggle";
import { CommandPalette } from "@/components/command-palette";
import { getLocale } from "@/lib/i18n";
import { getOwnerSession } from "@/lib/auth/session";

export async function SiteHeader() {
  const locale = await getLocale();
  const ownerSession = await getOwnerSession();

  return (
    <header className="site-header">
      <div className="shell flex h-[76px] items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5" aria-label="MorphFolio home">
          <span className="grid size-9 place-items-center rounded-xl bg-brand text-sm font-black text-white">M</span>
          <span className="text-sm font-bold tracking-[-.05em]">morphfolio<span className="text-brand">.</span></span>
        </Link>
        <div className="flex items-center gap-2">
          <ThemeToggle locale={locale} />
          <Link href={ownerSession ? "/owner" : "/sign-in"} className="primary-button !min-h-10 !px-4 !text-xs">
            {ownerSession ? "Dashboard" : "Sign in"}
            <ArrowUpRight size={13} aria-hidden="true" />
          </Link>
          <CommandPalette initialLocale={locale} />
        </div>
      </div>
    </header>
  );
}
