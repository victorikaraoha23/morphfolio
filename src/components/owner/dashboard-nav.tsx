"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, FolderGit2, LayoutDashboard, LogOut, PanelsTopLeft, Settings2, Palette, Globe, History } from "lucide-react";

const items = [
  { href: "/owner", label: "Overview", icon: LayoutDashboard },
  { href: "/owner/repositories", label: "Repositories", icon: FolderGit2 },
  { href: "/owner/drafts", label: "Review", icon: Activity },
  { href: "/owner/migrate", label: "Import", icon: Settings2 },
  { href: "/owner/cms", label: "Editor", icon: PanelsTopLeft },
  { href: "/owner/templates", label: "Templates", icon: Palette },
  { href: "/owner/publishing", label: "Publish", icon: Globe },
  { href: "/owner/activity", label: "Activity", icon: History }
];

export function DashboardNav({ email }: { email: string }) {
  const pathname = usePathname();

  return (
    <div className="mb-8 flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
      <nav aria-label="Workspace navigation" className="-mx-1 flex min-w-0 flex-nowrap gap-2 overflow-x-auto px-1 pb-2">
        {items.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} title={label} className={`secondary-button min-w-max !min-h-9 !px-3 !text-xs ${pathname === href ? "!border-brand !bg-brand/10 !text-brand" : ""}`}>
            <Icon size={14} aria-hidden="true" />{label}
          </Link>
        ))}
      </nav>
      <div className="flex items-center justify-between gap-3">
        <span className="max-w-48 truncate text-xs text-muted">{email}</span>
        <form action="/api/auth/logout" method="post">
          <button type="submit" className="secondary-button !min-h-9 !px-3 !text-xs"><LogOut size={14} />Sign out</button>
        </form>
      </div>
    </div>
  );
}
