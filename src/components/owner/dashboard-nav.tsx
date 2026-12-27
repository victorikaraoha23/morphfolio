"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Blocks, FileCheck2, Globe2, LogOut, Menu, PanelLeftClose, PanelLeftOpen, PanelsTopLeft, Sparkles, X } from "lucide-react";

import { WorkspaceCommandTrigger } from "@/components/owner/workspace-command-trigger";
import { ThemeToggle } from "@/components/theme-toggle";

const navigationGroups = [
  {
    label: "CREATE",
    items: [
      { href: "/owner/cms", label: "Studio", description: "Create and refine your website", icon: Sparkles }
    ]
  },
  {
    label: "CONTENT",
    items: [
      { href: "/owner/repositories", label: "Projects", description: "Connect work from GitHub", icon: Blocks },
      { href: "/owner/drafts", label: "Review", description: "Approve project details", icon: FileCheck2 },
      { href: "/owner/templates", label: "Preview", description: "Inspect your website", icon: PanelsTopLeft }
    ]
  },
  {
    label: "PUBLISH",
    items: [
      { href: "/owner/publishing", label: "Publish", description: "Make your website public", icon: Globe2 }
    ]
  }
] as const;

export function DashboardNav({ email, locale }: { email: string; locale: "en" | "fr" | "es" }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const currentItem = navigationGroups.flatMap((group) => group.items.map((item) => ({ ...item, group: group.label })))
    .find((item) => pathname === item.href || pathname.startsWith(item.href + "/"));
  const currentPageLabel = pathname.startsWith("/owner/activity") ? "Activity & diagnostics" : currentItem?.label ?? "Workspace";

  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [mobileOpen]);

  return (
    <>
      <div className="workspace-mobile-bar">
        <button type="button" className="workspace-mobile-menu-trigger" aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"} aria-expanded={mobileOpen} aria-controls="workspace-navigation" onClick={() => setMobileOpen((open) => !open)}>
          {mobileOpen ? <X size={19} aria-hidden="true" /> : <Menu size={19} aria-hidden="true" />}
          <span>Menu</span>
        </button>
        <Link href="/owner/cms" className="workspace-brand" aria-label="MorphFolio Studio">
          <span className="workspace-mark" aria-hidden="true"><span className="workspace-mark-glyph">m</span><i /></span>
          <span><strong>MorphFolio</strong><small>CREATIVE WORKSPACE</small></span>
        </Link>
        <span className="workspace-mobile-current" aria-current="page">{currentPageLabel}</span>
      </div>
      {mobileOpen ? <button type="button" className="workspace-mobile-backdrop" aria-label="Close navigation menu" onClick={() => setMobileOpen(false)} /> : null}
      <aside id="workspace-navigation" className={`workspace-sidebar${mobileOpen ? " is-mobile-open" : ""}${collapsed ? " is-collapsed" : ""}`} aria-label="MorphFolio workspace">
        <div className="workspace-brand-row">
          <Link href="/owner/cms" className="workspace-brand" aria-label="MorphFolio Studio">
            <span className="workspace-mark" aria-hidden="true"><span className="workspace-mark-glyph">m</span><i /></span>
            <span><strong>MorphFolio</strong><small>CREATIVE WORKSPACE</small></span>
          </Link>
          <button type="button" className="workspace-sidebar-collapse" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} onClick={() => setCollapsed((value) => !value)}>
            {collapsed ? <PanelLeftOpen size={17} aria-hidden="true" /> : <PanelLeftClose size={17} aria-hidden="true" />}
          </button>
          <button type="button" className="workspace-sidebar-close" aria-label="Close navigation menu" onClick={() => setMobileOpen(false)}><X size={18} aria-hidden="true" /></button>
        </div>

        <div className="workspace-switcher" aria-label="Current workspace">
          <span className="workspace-switcher-icon">{email.slice(0, 1).toUpperCase()}</span>
          <span className="workspace-switcher-copy"><strong>Personal workspace</strong><small>Private · Owner access</small></span>
          <span className="workspace-switcher-state" aria-hidden="true" />
        </div>

        <nav id="workspace-navigation-links" className="workspace-sidebar-nav" aria-label="Main navigation">
          {navigationGroups.map((group) => (
            <section className="workspace-nav-section" key={group.label} aria-label={group.label}>
              <p className="workspace-nav-caption">{group.label}</p>
              {group.items.map(({ href, label, description, icon: Icon }) => {
                const active = pathname === href || pathname.startsWith(`${href}/`);
                return (
                  <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`workspace-side-link${active ? " is-active" : ""}`} title={description} onClick={() => setMobileOpen(false)}>
                    <span className="workspace-side-icon"><Icon size={17} strokeWidth={1.8} aria-hidden="true" /></span>
                    <span className="workspace-side-label">{label}</span>
                    {active ? <span className="workspace-side-active" aria-hidden="true" /> : null}
                  </Link>
                );
              })}
            </section>
          ))}
        </nav>

        <div className="workspace-sidebar-secondary">
          <p className="workspace-nav-caption">MONITOR</p>
          <Link href="/owner/activity" aria-current={pathname.startsWith("/owner/activity") ? "page" : undefined} className={`workspace-side-link workspace-activity-link${pathname.startsWith("/owner/activity") ? " is-active" : ""}`} title="Review background jobs, syncs, and publishing events" onClick={() => setMobileOpen(false)}>
            <span className="workspace-side-icon"><Activity size={17} strokeWidth={1.8} aria-hidden="true" /></span>
            <span className="workspace-side-label">Activity & diagnostics</span>
          </Link>
        </div>

        <div className="workspace-sidebar-bottom">
          <div className="workspace-sidebar-utilities">
            <WorkspaceCommandTrigger />
            <ThemeToggle locale={locale} />
          </div>
          <div className="workspace-sidebar-divider" />
          <p className="workspace-nav-caption">ACCOUNT</p>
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
    </>
  );
}
