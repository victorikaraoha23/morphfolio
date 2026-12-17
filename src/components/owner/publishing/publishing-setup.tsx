"use client";

import { useState } from "react";

type Repository = {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  visibility: string;
  htmlUrl: string;
};

type Installation = {
  id: number;
  accountLogin: string;
};

type SavedTarget = {
  repositoryOwner: string;
  repositoryName: string;
  repositoryHtmlUrl: string;
  branchName: string;
  pagesSetupStatus: string;
};

type DestinationMode = "existing" | "new";

export function PublishingSetup({ initialTarget }: { initialTarget: SavedTarget | null }) {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [installation, setInstallation] = useState<Installation | null>(null);
  const [selectedRepository, setSelectedRepository] = useState("");
  const [mode, setMode] = useState<DestinationMode>("existing");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [target, setTarget] = useState(initialTarget);

  async function loadRepositories() {
    setError("");
    setRepositories([]);
    setSelectedRepository("");
    setLoading(true);
    try {
      const response = await fetch("/api/owner/publishing/repositories", {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      const data: unknown = await response.json();
      if (!response.ok) {
        const message = typeof data === "object" && data !== null && "error" in data
          ? String(data.error) : "Could not verify the GitHub installation.";
        throw new Error(message);
      }
      const result = data as { repositories?: Repository[]; installation?: Installation };
      setRepositories(result.repositories ?? []);
      setInstallation(result.installation ?? null);
      if (!result.repositories?.length) {
        setError("No eligible repositories are currently available. If you just created one, grant the existing MorphFolio App access to it, then refresh this list.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load repositories.");
    } finally {
      setLoading(false);
    }
  }

  async function saveTarget() {
    setError("");
    const repositoryId = Number(selectedRepository);
    if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) {
      setError("Select a repository before continuing.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/owner/publishing/repositories", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ repositoryId })
      });
      const data: unknown = await response.json();
      if (!response.ok) {
        const message = typeof data === "object" && data !== null && "error" in data
          ? String(data.error) : "Could not save the destination repository.";
        throw new Error(message);
      }
      const result = data as { target?: SavedTarget };
      if (!result.target) throw new Error("The server did not return the saved destination.");
      setTarget(result.target);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the destination.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {target ? (
        <section className="surface-card p-6 sm:p-8">
          <p className="eyebrow">Your publishing destination</p>
          <h2 className="mt-2 text-xl font-bold">{target.repositoryOwner}/{target.repositoryName}</h2>
          <a className="mt-1 inline-block text-sm text-brand underline" href={target.repositoryHtmlUrl} target="_blank" rel="noreferrer">Open GitHub repository</a>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line p-4">
              <p className="text-xs text-muted">Publishing branch</p>
              <p className="mt-1 font-semibold">{target.branchName}</p>
            </div>
            <div className="rounded-xl border border-line p-4">
              <p className="text-xs text-muted">GitHub Pages setup</p>
              <p className="mt-1 font-semibold">{target.pagesSetupStatus === "ready" ? "Ready" : "Needs configuration"}</p>
            </div>
          </div>
          <p className="mt-4 text-sm leading-6 text-muted">Your destination is connected. No files are written until you explicitly publish. Enable GitHub Pages manually and select the <code>{target.branchName}</code> branch as its source before the first deployment.</p>
        </section>
      ) : (
        <section className="surface-card p-6 sm:p-8">
          <p className="eyebrow">Step 1 · Choose where your site lives</p>
          <h2 className="mt-2 text-xl font-bold">Create a home for your portfolio.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Your published site belongs to your GitHub account. MorphFolio builds the static files and updates one dedicated branch; your site stays online independently of MorphFolio.</p>

          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setMode("new")}
              aria-pressed={mode === "new"}
              className={`rounded-xl border p-4 text-left transition ${mode === "new" ? "border-brand bg-brand/5" : "border-line hover:border-muted"}`}
            >
              <span className="block text-sm font-semibold">Create a new repository</span>
              <span className="mt-1 block text-xs leading-5 text-muted">Recommended for a clean, dedicated portfolio site.</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("existing")}
              aria-pressed={mode === "existing"}
              className={`rounded-xl border p-4 text-left transition ${mode === "existing" ? "border-brand bg-brand/5" : "border-line hover:border-muted"}`}
            >
              <span className="block text-sm font-semibold">Use an existing repository</span>
              <span className="mt-1 block text-xs leading-5 text-muted">Choose a repository already available to MorphFolio.</span>
            </button>
          </div>

          {mode === "new" ? (
            <div className="mt-6 rounded-xl border border-line p-5">
              <p className="text-sm font-semibold">Create the repository on GitHub</p>
              <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-6 text-muted">
                <li>Create a new, empty repository in your GitHub account. A name such as <code>my-portfolio</code> works well.</li>
                <li>Return to MorphFolio and grant the existing MorphFolio App access to that repository. You do not need to install another App.</li>
                <li>Load the connected repositories below and select the new repository.</li>
              </ol>
              <a href="https://github.com/new" target="_blank" rel="noreferrer" className="secondary-button mt-4 inline-flex">Create repository on GitHub ↗</a>
              {installation && (
                <a href={`https://github.com/settings/installations/${installation.id}`} target="_blank" rel="noreferrer" className="mt-3 block text-sm text-brand underline">
                  Configure MorphFolio repository access ↗
                </a>
              )}
              <p className="mt-3 text-xs leading-5 text-muted">For GitHub Free, use a public repository for GitHub Pages. Private-repository Pages availability depends on your GitHub plan.</p>
            </div>
          ) : (
            <div className="mt-6 rounded-xl border border-line p-5">
              <p className="text-sm font-semibold">Connect a repository you already own</p>
              <p className="mt-1 text-sm leading-6 text-muted">The repository must be included in the existing MorphFolio App installation. If it is missing, use the App access settings to add it; no second installation is required.</p>
            </div>
          )}

          <div className="mt-6 border-t border-line pt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">Available repositories</p>
                <p className="mt-1 text-xs text-muted">One reusable App authorization; access is limited to repositories you grant it.</p>
              </div>
              <button type="button" onClick={loadRepositories} disabled={loading} className="secondary-button">
                {loading ? "Checking GitHub…" : "Refresh repository list"}
              </button>
            </div>
            {repositories.length > 0 && (
              <div className="mt-5">
                <label htmlFor="destination-repository" className="text-sm font-semibold">Destination repository</label>
                <select id="destination-repository" value={selectedRepository} onChange={(event) => setSelectedRepository(event.target.value)} className="form-input mt-2 w-full">
                  <option value="">Choose a repository</option>
                  {repositories.map((repository) => (
                    <option key={repository.id} value={repository.id}>{repository.fullName} · {repository.visibility}</option>
                  ))}
                </select>
                <p className="mt-2 text-xs text-muted">Only active, non-archived repositories owned by your connected GitHub account are listed.</p>
                <button type="button" onClick={saveTarget} disabled={saving || !selectedRepository} className="primary-button mt-4">
                  {saving ? "Connecting repository…" : "Connect this repository"}
                </button>
              </div>
            )}
            {error && <p role="alert" className="notice-error mt-5">{error}</p>}
          </div>
        </section>
      )}

      <section className="surface-card p-6 sm:p-8">
        <p className="eyebrow">What MorphFolio can access</p>
        <ul className="mt-3 space-y-2 text-sm leading-6 text-muted">
          <li>• Approve the existing MorphFolio GitHub App once; its authorization is reusable for repositories you grant it access to.</li>
          <li>• Source synchronization remains read-only.</li>
          <li>• A short-lived Contents-write token is scoped to the selected destination repository for publishing.</li>
          <li>• Publishing is restricted to the dedicated <code>morphfolio-site</code> branch and its ownership marker.</li>
          <li>• Connecting a repository does not write files, change Pages settings, or modify your default branch.</li>
        </ul>
      </section>
    </div>
  );
}
