"use client";

import { usePathname } from "next/navigation";
import { ShieldCheck } from "lucide-react";

const routes = [
  { href: "/owner/cms", section: "CREATE", label: "Studio" },
  { href: "/owner/repositories", section: "CONTENT", label: "Projects" },
  { href: "/owner/drafts", section: "CONTENT", label: "Review" },
  { href: "/owner/templates", section: "CONTENT", label: "Preview" },
  { href: "/owner/publishing", section: "PUBLISH", label: "Publish" },
  { href: "/owner/activity", section: "MONITOR", label: "Activity & diagnostics" }
] as const;

export function WorkspaceTopbar() {
  const pathname = usePathname();
  const current = routes.find((route) => pathname === route.href || pathname.startsWith(route.href + "/"));

  return (
    <header className="workspace-topbar">
      <div className="workspace-topbar-context" aria-label="Current location">
        <span className="workspace-topbar-kicker">WORKSPACE</span>
        <span className="workspace-topbar-divider" aria-hidden="true">/</span>
        <span className="workspace-topbar-section">{current?.section ?? "WORKSPACE"}</span>
        <span className="workspace-topbar-divider" aria-hidden="true">/</span>
        <span className="workspace-topbar-current" aria-current="page">{current?.label ?? "Overview"}</span>
      </div>
      <div className="workspace-topbar-actions">
        <span className="workspace-private-indicator"><ShieldCheck size={14} aria-hidden="true" /> Private workspace</span>
      </div>
    </header>
  );
}
