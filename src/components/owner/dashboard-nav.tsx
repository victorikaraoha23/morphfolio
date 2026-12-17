import Link from "next/link";
import { Activity, FolderGit2, LayoutDashboard, LogOut, PanelsTopLeft, Settings2, Palette, Globe } from "lucide-react";

const items = [
  { href: "/owner", label: "Overview", icon: LayoutDashboard },
  { href: "/owner/repositories", label: "Repositories", icon: FolderGit2 },
  { href: "/owner/drafts", label: "Project review", icon: Activity },
  { href: "/owner/migrate", label: "Portfolio migration", icon: Settings2 },
  { href: "/owner/cms", label: "Portfolio CMS", icon: PanelsTopLeft },
  { href: "/owner/templates", label: "Templates & preview", icon: Palette },
  { href: "/owner/publishing", label: "Publishing", icon: Globe }
];

export function DashboardNav({ email }: { email: string }) {
  return (
    <div className="mb-8 flex flex-col gap-4 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
      <nav aria-label="Owner dashboard" className="flex flex-wrap gap-2">
        {items.map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="secondary-button !min-h-9 !px-3 !text-xs">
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
