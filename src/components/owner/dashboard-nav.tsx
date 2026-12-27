"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity, Blocks, FileCheck2, Globe2,
  LogOut, PanelsTopLeft, Sparkles
} from "lucide-react";

const primaryItems = [
  { href: "/owner/cms", label: "Studio", description: "Create and refine your website", icon: Sparkles },
  { href: "/owner/repositories", label: "Projects", description: "Connect work from GitHub", icon: Blocks },
  { href: "/owner/drafts", label: "Review", description: "Approve project details", icon: FileCheck2 },
  { href: "/owner/templates", label: "Preview", description: "Inspect your website", icon: PanelsTopLeft },
  { href: "/owner/publishing", label: "Publish", description: "Make your website public", icon: Globe2 }
] as const;

export function DashboardNav({ email }: { email: string }) {
  const pathname = usePathname();
  return (
    <aside className="workspace-sidebar" aria-label="MorphFolio workspace">
      <div className="workspace-brand-row">
        <Link href="/owner/cms" className="workspace-brand" aria-label="MorphFolio Studio">
          <span className="workspace-mark" aria-hidden="true"><span className="workspace-mark-glyph">m</span><i /></span>
          <span><strong>MorphFolio</strong><small>CREATIVE WORKSPACE</small></span>
        </Link>
      </div>

      <div className="workspace-switcher" aria-label="Current workspace">
        <span className="workspace-switcher-icon">{email.slice(0, 1).toUpperCase()}</span>
        <span className="workspace-switcher-copy"><strong>Personal workspace</strong><small>Private · Owner access</small></span>
        <span className="workspace-switcher-state" aria-hidden="true" />
      </div>

      <nav className="workspace-sidebar-nav" aria-label="Main navigation">
        <p className="workspace-nav-caption">YOUR WORK</p>
        {primaryItems.map(({ href, label, description, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`workspace-side-link${active ? " is-active" : ""}`} title={description}>
              <span className="workspace-side-icon"><Icon size={17} strokeWidth={1.8} aria-hidden="true" /></span>
              <span className="workspace-side-label">{label}</span>
              {active ? <span className="workspace-side-active" aria-hidden="true" /> : null}
            </Link>
          );
        })}
      </nav>
      <div className="workspace-sidebar-secondary">
        <Link href="/owner/activity" aria-current={pathname.startsWith("/owner/activity") ? "page" : undefined} className={`workspace-side-link workspace-activity-link${pathname.startsWith("/owner/activity") ? " is-active" : ""}`}>
          <span className="workspace-side-icon"><Activity size={17} strokeWidth={1.8} aria-hidden="true" /></span>
          <span className="workspace-side-label">Activity & diagnostics</span>
        </Link>
      </div>

      <div className="workspace-sidebar-bottom">
        <div className="workspace-sidebar-divider" />
        <div className="workspace-user-row">
          <span className="workspace-user-avatar">{email.slice(0, 1).toUpperCase()}</span>
          <span className="workspace-user-copy"><strong>{email}</strong><small>Workspace owner</small></span>
          <form action="/api/auth/logout" method="post">
            <button type="submit" className="workspace-logout" aria-label="Sign out" title="Sign out"><LogOut size={16} /></button>
          </form>
        </div>
        <p className="workspace-sidebar-footnote">Your work stays private until you publish.</p>
      </div>
    </aside>
  );
}
