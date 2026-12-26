"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  FilePenLine,
  FolderGit2,
  Globe,
  LayoutDashboard,
  LogOut,
  PanelsTopLeft,
  Sparkles,
  Activity
} from "lucide-react";

const workspaceItems = [
  { href: "/owner", label: "Overview", description: "Portfolio progress", icon: LayoutDashboard },
  { href: "/owner/repositories", label: "Projects", description: "Choose GitHub repositories", icon: FolderGit2 },
  { href: "/owner/drafts", label: "Review project details", description: "Approve AI-prepared project information", icon: Sparkles },
  { href: "/owner/templates", label: "Preview website", description: "Review your generated website", icon: PanelsTopLeft },
  { href: "/owner/cms", label: "Edit portfolio information", description: "Profile, projects and professional details", icon: FilePenLine }
] as const;

export function DashboardNav({ email }: { email: string }) {
  const pathname = usePathname();
  const workspaceActive = workspaceItems.some((item) => pathname === item.href || pathname.startsWith(item.href + "/"));
  const builderActive = pathname === "/owner/cms" || pathname.startsWith("/owner/cms/");
  const publishActive = pathname === "/owner/publishing" || pathname.startsWith("/owner/publishing/");
  const reportsActive = pathname === "/owner/activity" || pathname.startsWith("/owner/activity/");

  return (
    <div className="workspace-nav-wrap">
      <nav aria-label="Workspace navigation" className="workspace-nav">
        <Link href="/owner/cms" aria-current={builderActive ? "page" : undefined}
          className={`workspace-nav-link ${builderActive ? "is-active" : ""}`}>
          <Sparkles size={16} aria-hidden="true" />Build with AI
        </Link>
        <details className={`workspace-nav-group ${workspaceActive && !builderActive ? "is-active" : ""}`} open={workspaceActive && !builderActive}>
          <summary className={`workspace-nav-link ${workspaceActive && !builderActive ? "is-active" : ""}`} aria-label="Open workspace tools">
            <LayoutDashboard size={16} aria-hidden="true" />Workspace <ChevronDown size={13} className="workspace-nav-chevron" aria-hidden="true" />
          </summary>
          <div className="workspace-nav-menu" aria-label="Workspace tools">
            {workspaceItems.filter((item) => item.href !== "/owner/cms").map(({ href, label, description, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(href + "/");
              return <Link key={href} href={href} aria-current={active ? "page" : undefined} className="workspace-nav-menu-link">
                <span className="flex items-center gap-2 text-sm font-semibold"><Icon size={15} aria-hidden="true" />{label}</span>
                <span className="mt-1 block pl-[23px] text-xs text-muted">{description}</span>
              </Link>;
            })}
          </div>
        </details>
        <Link href="/owner/publishing" aria-current={publishActive ? "page" : undefined}
          className={`workspace-nav-link ${publishActive ? "is-active" : ""}`}>
          <Globe size={16} aria-hidden="true" />Publish
        </Link>
        <Link href="/owner/activity" aria-current={reportsActive ? "page" : undefined}
          className={`workspace-nav-link ${reportsActive ? "is-active" : ""}`}>
          <Activity size={16} aria-hidden="true" />Activity
        </Link>
      </nav>
      <div className="workspace-account">
        <span className="workspace-account-email" title={email}>{email}</span>
        <form action="/api/auth/logout" method="post">
          <button type="submit" className="workspace-signout"><LogOut size={14} aria-hidden="true" /><span>Sign out</span></button>
        </form>
      </div>
    </div>
  );
}
