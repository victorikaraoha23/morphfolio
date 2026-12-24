"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  CircleGauge,
  FilePenLine,
  FolderGit2,
  Globe,
  LayoutDashboard,
  LogOut,
  PanelsTopLeft,
  Sparkles,
  Activity
} from "lucide-react";

const buildItems = [
  { href: "/owner/repositories", label: "Projects", description: "Choose GitHub repositories", icon: FolderGit2 },
  { href: "/owner/drafts", label: "Review descriptions", description: "Approve generated project content", icon: Sparkles },
  { href: "/owner/cms", label: "Edit portfolio", description: "Your introduction and project details", icon: FilePenLine },
  { href: "/owner/templates", label: "Preview website", description: "Check the site before publishing", icon: PanelsTopLeft }
] as const;

export function DashboardNav({ email }: { email: string }) {
  const pathname = usePathname();
  const buildActive = buildItems.some((item) => pathname === item.href || pathname.startsWith(item.href + "/"));
  const overviewActive = pathname === "/owner";
  const publishActive = pathname === "/owner/publishing" || pathname.startsWith("/owner/publishing/");
  const reportsActive = pathname === "/owner/activity" || pathname.startsWith("/owner/activity/");

  return (
    <div className="workspace-nav-wrap">
      <nav aria-label="Workspace navigation" className="workspace-nav">
        <Link href="/owner" aria-current={overviewActive ? "page" : undefined}
          className={`workspace-nav-link ${overviewActive ? "is-active" : ""}`}>
          <LayoutDashboard size={16} aria-hidden="true" />Overview
        </Link>
        <details className={`workspace-nav-group ${buildActive ? "is-active" : ""}`}>
          <summary className={`workspace-nav-link ${buildActive ? "is-active" : ""}`} aria-label="Open portfolio building pages">
            <CircleGauge size={16} aria-hidden="true" />Build <ChevronDown size={13} className="workspace-nav-chevron" aria-hidden="true" />
          </summary>
          <div className="workspace-nav-menu" aria-label="Portfolio building">
            {buildItems.map(({ href, label, description, icon: Icon }) => {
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
          <Activity size={16} aria-hidden="true" />Reports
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
