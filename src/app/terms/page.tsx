import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms",
  description: "Terms for using the MorphFolio private preview.",
  robots: { index: false, follow: true }
};

const sections = [
  { title: "Preview access", body: "MorphFolio is currently an invite-only private preview. Access may be limited, suspended or withdrawn while features are tested. Public self-service registration is not currently available." },
  { title: "Your account and GitHub access", body: "You must use a GitHub account you control and authorize only repositories you are entitled to manage. You are responsible for protecting your GitHub account and reviewing the permissions granted to the MorphFolio GitHub App. You may revoke the App installation through GitHub." },
  { title: "Your content and permissions", body: "You retain ownership of content you submit. You give MorphFolio permission to store, process, transform and publish that content only as needed to provide the features you request. You must have the rights and permissions required for all text, images, links, code and other material you add." },
  { title: "AI-assisted features", body: "AI-generated project descriptions and other suggestions may be incomplete, inaccurate or misleading. You are responsible for reviewing and approving generated content before it is used in your portfolio. Do not submit secrets, credentials, private keys or data you are not authorized to process." },
  { title: "Publishing and repositories", body: "Publishing is an explicit action. When configured, MorphFolio writes generated static-site files to the dedicated morphfolio-site branch in the repository you select and may configure GitHub Pages for that repository. You are responsible for choosing the correct destination and checking the resulting public website. MorphFolio is not responsible for content you intentionally publish publicly." },
  { title: "Acceptable use", body: "Do not use MorphFolio to violate laws, infringe intellectual-property or privacy rights, distribute malware, attempt unauthorized access, interfere with the service, or process information you do not have permission to use." },
  { title: "Availability and changes", body: "The preview is provided for evaluation and may contain defects, interruptions or incomplete features. Features, limits and these terms may change. Do not rely on the preview as the sole copy of important portfolio content; keep your own backups." },
  { title: "Operator and contact details", body: "The legal operator identity, governing law, dispute venue and formal support contact have not yet been finalized for public launch. These details must be completed before public self-service registration or paid plans are enabled." }
];

export default function TermsPage() {
  return (
    <main className="min-h-screen">
      <header className="site-header"><div className="shell flex h-[68px] items-center justify-between">
        <Link href="/" className="text-sm font-bold tracking-[-.04em]">MorphFolio<span className="text-brand">.</span></Link>
        <Link href="/sign-in" className="secondary-button !min-h-9 !px-4 !text-xs">Workspace sign in</Link>
      </div></header>
      <article className="shell max-w-4xl py-12 sm:py-16">
        <p className="eyebrow">Legal · Private preview</p>
        <h1 className="mt-3 text-4xl font-bold tracking-[-.06em] sm:text-5xl">Terms of use</h1>
        <p className="mt-4 text-sm text-muted">Last updated: 17 December 2026</p>
        <aside className="mt-7 rounded-xl border border-line bg-panel p-4 text-sm leading-6 text-muted" role="note">
          <strong>Preview notice.</strong> These terms are a product-specific draft, not finalized legal advice. The legal operator, governing law, dispute venue and formal contact details must be completed before public registration or paid plans are enabled.
        </aside>
        <p className="mt-8 max-w-3xl text-base leading-8 text-muted">By using the MorphFolio private preview, you agree to use it responsibly and understand that it is an evolving software service.</p>
        <div className="mt-10 space-y-8">
          {sections.map((section, index) => <section key={section.title} className="border-t border-line pt-6">
            <h2 className="text-xl font-bold">{index + 1}. {section.title}</h2>
            <p className="mt-3 text-sm leading-7 text-muted">{section.body}</p>
          </section>)}
        </div>
        <div className="mt-12 border-t border-line pt-6"><Link href="/privacy" className="text-sm font-semibold text-brand hover:underline">Read the privacy notice →</Link></div>
      </article>
    </main>
  );
}
