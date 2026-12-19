import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy",
  description: "How MorphFolio handles account, GitHub, portfolio and AI-assisted content data.",
  robots: { index: false, follow: true }
};

const sections = [
  { title: "Information the preview processes", body: [
    "When you sign in, MorphFolio receives your GitHub account identifier, username and public profile image through GitHub OAuth. The preview may also store the account email configured for the workspace.",
    "When you connect the MorphFolio GitHub App, the service processes repository identifiers, names, visibility, default-branch metadata and repository content needed for the features you use. Repository access is limited to repositories selected in the GitHub App installation.",
    "Portfolio data includes profile details, project descriptions, skills, experience, links, saved revisions, publishing destinations, deployment history and workspace activity."
  ]},
  { title: "How information is used", body: [
    "MorphFolio uses this information to authenticate you, maintain your workspace, synchronize repository context, generate optional project suggestions, render portfolio previews and publish the static website you request.",
    "AI-assisted features may send relevant repository or portfolio content to the model provider configured for the service through Vercel AI Gateway. Do not submit secrets, credentials, private keys or information you are not authorized to process. AI suggestions remain subject to your review."
  ]},
  { title: "GitHub permissions and publishing", body: [
    "The GitHub App uses repository-scoped permissions. Repository synchronization is read-only. When you explicitly configure publishing, MorphFolio uses write access only for the selected destination repository and its dedicated morphfolio-site branch, and checks the Pages configuration and, when needed, guides you to choose the dedicated branch in GitHub's Pages settings. MorphFolio does not change Pages settings automatically or request GitHub Administration permission.",
    "MorphFolio does not need GitHub account-administration permission. Connecting a repository is not, by itself, authorization to publish its contents."
  ]},
  { title: "Service providers and storage", body: [
    "The preview uses GitHub for identity and repository access, Vercel for application hosting and Neon for database storage. AI-assisted features use the configured model provider through Vercel AI Gateway. These providers process information as needed to deliver the service and are subject to their own terms and privacy documentation.",
    "The service stores account, workspace, repository, portfolio and operational records in its application database. This preview does not yet provide a self-service account-deletion control or a published fixed retention schedule."
  ]},
  { title: "Security and your choices", body: [
    "MorphFolio uses workspace-scoped data access, short-lived sessions, repository-scoped GitHub authorization and explicit publishing actions. No online service can guarantee absolute security.",
    "You control which repositories are granted to the GitHub App and which projects you choose to feature. You can remove the GitHub App installation through GitHub settings; doing so stops future access but may not immediately erase historical records held by the preview."
  ]},
  { title: "Changes and contact", body: [
    "This page describes the current private preview and may change as the product evolves. The legal operator details, privacy-request contact address, hosting/data-region disclosures and retention schedule still need to be finalized before public self-service registration opens.",
    "For now, use the support channel provided with your private-preview invitation for privacy questions or data requests."
  ]}
];

export default function PrivacyPage() {
  return (
    <main className="min-h-screen">
      <header className="site-header"><div className="shell flex h-[68px] items-center justify-between">
        <Link href="/" className="text-sm font-bold tracking-[-.04em]">MorphFolio<span className="text-brand">.</span></Link>
        <Link href="/sign-in" className="secondary-button !min-h-9 !px-4 !text-xs">Workspace sign in</Link>
      </div></header>
      <article className="shell max-w-4xl py-12 sm:py-16">
        <p className="eyebrow">Legal · Private preview</p>
        <h1 className="mt-3 text-4xl font-bold tracking-[-.06em] sm:text-5xl">Privacy notice</h1>
        <p className="mt-4 text-sm text-muted">Last updated: 17 December 2026</p>
        <aside className="mt-7 rounded-xl border border-line bg-panel p-4 text-sm leading-6 text-muted" role="note">
          <strong>Preview notice.</strong> This is a transparent description of current product behavior, not a finalized legal policy. The legal operator identity, privacy contact, data-region details and retention schedule must be completed before public registration is enabled.
        </aside>
        <p className="mt-8 max-w-3xl text-base leading-8 text-muted">This notice explains what MorphFolio processes when you use the invite-only preview. It is written to describe the current implementation, not to promise controls or protections that are not yet available.</p>
        <div className="mt-10 space-y-9">
          {sections.map((section, index) => <section key={section.title} className="border-t border-line pt-6">
            <h2 className="text-xl font-bold">{index + 1}. {section.title}</h2>
            <div className="mt-3 space-y-3">{section.body.map((paragraph) => <p key={paragraph} className="text-sm leading-7 text-muted">{paragraph}</p>)}</div>
          </section>)}
        </div>
        <div className="mt-12 border-t border-line pt-6"><Link href="/terms" className="text-sm font-semibold text-brand hover:underline">Read the terms of use →</Link></div>
      </article>
    </main>
  );
}
