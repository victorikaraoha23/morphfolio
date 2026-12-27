import type { ReactNode } from "react";
import { redirect } from "next/navigation";

import { DashboardNav } from "@/components/owner/dashboard-nav";
import { WorkspaceTopbar } from "@/components/owner/workspace-topbar";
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
      <DashboardNav email={session.email ?? session.login} locale={locale} />
      <div className="workspace-main-column">
        <WorkspaceTopbar />
        <div className="workspace-content">{children}</div>
      </div>
      <CommandPalette initialLocale={locale} />
    </div>
  );
}
