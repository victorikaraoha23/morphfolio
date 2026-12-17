"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Github, RefreshCw, Unplug } from "lucide-react";
import { requestJson } from "@/lib/api/client";

export function GitHubIntegrationCard({ installation }: {
  installation: { login: string; installedAt: string } | null;
}) {
  const router = useRouter();
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState("");

  async function disconnect() {
    if (!window.confirm("Disconnect MorphFolio from GitHub? Repository syncing will stop and linked projects will be unpublished until you reconnect.")) return;
    setDisconnecting(true);
    setError("");
    try {
      await requestJson("/api/github/disconnect", { method: "POST" }, "Could not disconnect GitHub.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not disconnect GitHub.");
    } finally {
      setDisconnecting(false);
    }
  }

  return <section className="surface-card p-6 sm:p-7">
    <div className="flex items-center justify-between gap-3">
      <div><p className="eyebrow">Integration</p><h2 className="mt-2 text-xl font-bold">GitHub App</h2></div>
      <Github size={22} className="text-brand" aria-hidden="true" />
    </div>
    {installation ? <>
      <div className="mt-4 flex items-center gap-2 text-sm"><span className="size-2 rounded-full bg-positive" /><strong>{installation.login}</strong><span className="text-muted">· Connected</span></div>
      <p className="mt-2 text-xs leading-6 text-muted">Installed {new Date(installation.installedAt).toLocaleDateString()}. Repository synchronization is read-only. Publishing is a separate action that uses a short-lived token restricted to the destination repository you select.</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Link href="/owner/repositories" className="secondary-button">Manage repositories</Link>
        <button type="button" onClick={() => void disconnect()} disabled={disconnecting} className="secondary-button !text-negative disabled:opacity-60">
          {disconnecting ? <RefreshCw size={14} className="animate-spin" /> : <Unplug size={14} />} Disconnect
        </button>
      </div>
    </> : <>
      <p className="mt-4 text-sm leading-7 text-muted">Connect your GitHub App to discover repositories, monitor changes and prepare project drafts. Synchronization is read-only; publishing uses a separate, narrowly scoped write action only when you request it.</p>
      <Link href="/api/github/install" className="primary-button mt-5">Connect GitHub <Github size={15} /></Link>
    </>}
      <details className="mt-5 rounded-xl border border-line p-4">
        <summary className="cursor-pointer text-sm font-semibold">What access does MorphFolio use?</summary>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-xs leading-6 text-muted">
          <li>GitHub asks you to approve the MorphFolio App and choose which repositories it can access.</li>
          <li>Repository synchronization uses read-only access. MorphFolio does not change your source code while syncing.</li>
          <li>When you explicitly publish, MorphFolio requests a short-lived write token limited to the single destination repository and writes only to the dedicated morphfolio-site branch.</li>
          <li>GitHub Pages setup remains under your control. MorphFolio guides you through the one-time branch selection if needed.</li>
        </ol>
        <p className="mt-3 text-xs leading-5 text-muted">You can change repository access or uninstall the App later in GitHub settings.</p>
      </details>
    {error ? <p className="notice-error" role="alert">{error}</p> : null}
  </section>;
}
