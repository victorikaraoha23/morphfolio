"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, ChevronDown, FolderGit2, Globe, LayoutDashboard, LogOut, PanelsTopLeft } from "lucide-react";

const primaryItems = [{ href: "/owner", label: "Overview", icon: LayoutDashboard }] as const;
const groups = [
  { label: "Projects", icon: FolderGit2, links: [
    { href: "/owner/repositories", label: "Repositories", description: "Connected GitHub repositories" },
    { href: "/owner/drafts", label: "Project review", description: "Review suggested project content" }
  ]},
  { label: "Portfolio", icon: PanelsTopLeft, links: [
    { href: "/owner/cms", label: "Content editor", description: "Profile, projects and portfolio content" },
    { href: "/owner/templates", label: "Preview & appearance", description: "Review the generated website" }
  ]}
] as const;
const trailingItems = [
  { href: "/owner/publishing", label: "Publish", icon: Globe },
  { href: "/owner/activity", label: "Activity", icon: Activity }
] as const;

export function DashboardNav({ email }: { email: string }) {
  const pathname = usePathname();
  const isGroupActive = (links: readonly { href: string }[]) => links.some(({ href }) => pathname === href || pathname.startsWith(href + "/"));

  return (
    <div className="workspace-nav-wrap">
      <nav aria-label="Workspace navigation" className="workspace-nav">
        {primaryItems.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} className={`workspace-nav-link ${pathname === href ? "is-active" : ""}`}>
            <Icon size={16} aria-hidden="true" />{label}
          </Link>
        ))}
        {groups.map(({ label, icon: Icon, links }) => {
          const active = isGroupActive(links);
          return (
            <details key={label} className="workspace-nav-group" open={active}>
              <summary className={`workspace-nav-link ${active ? "is-active" : ""}`}>
                <Icon size={16} aria-hidden="true" />{label}<ChevronDown size={13} className="workspace-nav-chevron" aria-hidden="true" />
              </summary>
              <div className="workspace-nav-menu">
                {links.map((link) => (
                  <Link key={link.href} href={link.href} aria-current={pathname === link.href ? "page" : undefined} className="workspace-nav-menu-link">
                    <span className="block text-sm font-semibold">{link.label}</span>
                    <span className="mt-1 block text-xs text-muted">{link.description}</span>
                  </Link>
                ))}
              </div>
            </details>
          );
        })}
        {trailingItems.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={pathname === href || pathname.startsWith(href + "/") ? "page" : undefined} className={`workspace-nav-link ${pathname === href || pathname.startsWith(href + "/") ? "is-active" : ""}`}>
            <Icon size={16} aria-hidden="true" />{label}
          </Link>
        ))}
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
