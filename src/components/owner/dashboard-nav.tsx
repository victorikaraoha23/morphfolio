"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FolderGit2, Globe, LayoutDashboard, LogOut, PanelsTopLeft } from "lucide-react";

const items = [
  { href: "/owner", label: "Home", icon: LayoutDashboard },
  { href: "/owner/repositories", label: "Projects", icon: FolderGit2 },
  { href: "/owner/cms", label: "Portfolio", icon: PanelsTopLeft },
  { href: "/owner/publishing", label: "Publish", icon: Globe }
] as const;

export function DashboardNav({ email }: { email: string }) {
  const pathname = usePathname();

  return (
    <div className="workspace-nav-wrap">
      <nav aria-label="Workspace navigation" className="workspace-nav">
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== "/owner" && pathname.startsWith(href + "/"));
          return <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={`workspace-nav-link ${active ? "is-active" : ""}`}>
            <Icon size={16} aria-hidden="true" />{label}
          </Link>;
        })}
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
