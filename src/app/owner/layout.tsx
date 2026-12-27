import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";

import { DashboardNav } from "@/components/owner/dashboard-nav";
import { WorkspaceCommandTrigger } from "@/components/owner/workspace-command-trigger";
import { ThemeToggle } from "@/components/theme-toggle";
import { CommandPalette } from "@/components/command-palette";
import { getLocale } from "@/lib/i18n";
import { getOwnerSession } from "@/lib/auth/session";

export default async function OwnerLayout({ children }: { children: ReactNode }) {
  const [session, locale] = await Promise.all([getOwnerSession(), getLocale()]);
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");

  return (
    <div className="workspace-shell">
      <a className="skip-link" href="#main-content">Skip to workspace content</a>
      <DashboardNav email={session.email ?? session.login} />
      <div className="workspace-main-column">
        <header className="workspace-topbar">
          <div className="workspace-topbar-context">
            <span className="workspace-topbar-kicker">WORKSPACE</span>
            <span className="workspace-topbar-divider">/</span>
            <span className="workspace-topbar-current">{locale === "fr" ? "Votre portfolio" : locale === "es" ? "Tu portfolio" : "Your portfolio"}</span>
          </div>
          <div className="workspace-topbar-actions">
            <span className="workspace-private-indicator"><ShieldCheck size={14} aria-hidden="true" /> Private</span>
            <WorkspaceCommandTrigger />
            <ThemeToggle locale={locale} />
          </div>
        </header>
        <div className="workspace-content">{children}</div>
      </div>
      <CommandPalette initialLocale={locale} />
    </div>
  );
}
