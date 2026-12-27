import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { SiteLanguage } from "@/components/owner/cms/site-language";
import { getOwnerSession } from "@/lib/auth/session";
import { getPortfolioForWorkspace } from "@/lib/cms/access";
export const metadata: Metadata = { title: "Settings", robots: { index: false, follow: false } };
export default async function OwnerSettingsPage() {
  const session = await getOwnerSession();
  if (!session?.workspaceId) redirect("/sign-in");
  const portfolio = await getPortfolioForWorkspace(session.workspaceId);
  if (!portfolio) redirect("/owner");
  const initialLocale = portfolio.settings && ["en", "fr", "es"].includes(String(portfolio.settings.siteLocale)) ? portfolio.settings.siteLocale as "en" | "fr" | "es" : "en";
  return <main id="main-content" className="shell min-h-[80vh] py-10 sm:py-14"><div className="mb-7 flex flex-wrap items-center justify-between gap-3"><div><p className="eyebrow">WORKSPACE PREFERENCES</p><h1 className="mt-2 text-3xl font-bold tracking-[-.055em] sm:text-4xl">Settings</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">A few preferences for how your portfolio is presented. You can leave the defaults as they are.</p></div><Link href="/owner/cms" className="secondary-button">Back to Studio</Link></div><div className="mx-auto max-w-3xl"><SiteLanguage initialLocale={initialLocale} /></div></main>;
}
