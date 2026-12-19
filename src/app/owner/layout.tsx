import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";

import { DashboardNav } from "@/components/owner/dashboard-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { getLocale } from "@/lib/i18n";
import { getOwnerSession } from "@/lib/auth/session";

export default async function OwnerLayout({ children }: { children: ReactNode }) {
  const [session, locale] = await Promise.all([getOwnerSession(), getLocale()]);
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");

  return (
    <div className="workspace-shell">
      <a className="skip-link" href="#main-content">Skip to workspace content</a>
      <header className="workspace-header">
        <div className="shell flex min-h-[68px] items-center justify-between gap-4">
          <Link href="/owner" className="flex items-center gap-3" aria-label="MorphFolio workspace home">
            <span className="workspace-mark" aria-hidden="true">M<span>.</span></span>
            <span className="text-sm font-bold tracking-[-.04em]">MorphFolio</span>
          </Link>
          <div className="flex items-center gap-3"><span className="workspace-label">OWNER WORKSPACE</span><ThemeToggle locale={locale} /></div>
        </div>
      </header>
      <div className="shell">
        <DashboardNav email={session.email ?? session.login} />
      </div>
      {children}
    </div>
  );
}
