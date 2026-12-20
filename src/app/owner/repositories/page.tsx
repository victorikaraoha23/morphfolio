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
    <main id="main-content" tabIndex={-1} className="shell min-h-[75vh] py-14 sm:py-20">
      <div className="mx-auto max-w-5xl">
        <p className="eyebrow">Private owner workspace</p>
        <h1 className="mt-4 text-4xl font-bold tracking-[-.055em] sm:text-5xl">Choose your projects</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-muted">
          Choose which GitHub projects should be considered for your portfolio. MorphFolio will prepare a short description for you to review.
        </p>
        <div className="mb-6 flex flex-wrap gap-3"><Link href="/owner/drafts" className="secondary-button">Review project descriptions</Link><Link href="/owner/cms" className="secondary-button">Add your introduction</Link></div>
        <RepositoryManager ownerLogin={session.login} />
      </div>
    </main>
  </>;
}
