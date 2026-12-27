import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { RepositoryManager } from "@/components/owner/repository-manager";
import { getOwnerSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Choose projects", robots: { index: false, follow: false }
};

export default async function OwnerRepositoriesPage() {
  const session = await getOwnerSession();
  if (!session) redirect("/sign-in");
  if (!session.workspaceId) redirect("/sign-in?error=workspace");
  return <>
    <main id="main-content" tabIndex={-1} className="shell min-h-[75vh] py-10 sm:py-14">
      <div className="mx-auto max-w-5xl">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-3">
          <Link href="/owner/cms" className="text-xs font-semibold text-muted hover:text-foreground">← Back to Studio</Link>
          <span className="status-pill">Optional · GitHub connection</span>
        </div>
        <p className="eyebrow">Choose what to showcase</p>
        <h1 className="mt-2 text-3xl font-bold tracking-[-.055em] sm:text-4xl">Your GitHub projects</h1>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-muted">
          GitHub is optional. If you connect it, choose the projects you want to feature. Your code stays on GitHub, and you review every description before it becomes portfolio content.
        </p>
        <RepositoryManager ownerLogin={session.login} />
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <span className="text-xs text-muted">Connected repositories create reviewable project drafts. You can also return to Studio without connecting GitHub.</span>
          <Link href="/owner/drafts" className="primary-button">Review imported projects →</Link>
        </div>
      </div>
    </main>
  </>;
}
