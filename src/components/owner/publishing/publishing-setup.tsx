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

type SavedTarget = {
  repositoryOwner: string;
  repositoryName: string;
  repositoryHtmlUrl: string;
  branchName: string;
  pagesSetupStatus: string;
};

export function PublishingSetup({ initialTarget }: { initialTarget: SavedTarget | null }) {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepository, setSelectedRepository] = useState("");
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
      const result = data as { repositories?: Repository[] };
      setRepositories(result.repositories ?? []);
      if (!result.repositories?.length) setError("No eligible repositories were found. Check that the existing MorphFolio App installation can access a repository you own.");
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
          <p className="eyebrow">Connected destination</p>
          <h2 className="mt-2 text-xl font-bold">{target.repositoryOwner}/{target.repositoryName}</h2>
          <a className="mt-1 inline-block text-sm text-brand underline" href={target.repositoryHtmlUrl} target="_blank" rel="noreferrer">Open GitHub repository</a>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-line p-4"><p className="text-xs text-muted">Publishing branch</p><p className="mt-1 font-semibold">{target.branchName}</p></div>
            <div className="rounded-xl border border-line p-4"><p className="text-xs text-muted">GitHub Pages setup</p><p className="mt-1 font-semibold">Needs configuration</p></div>
          </div>
          <p className="mt-4 text-sm leading-6 text-muted">The destination is saved. No repository files have been written. Enable GitHub Pages manually and select this branch as its publishing source before the first deployment.</p>
        </section>
      ) : (
        <section className="surface-card p-6 sm:p-8">
          <p className="eyebrow">Step 1 · Choose destination</p>
          <h2 className="mt-2 text-xl font-bold">Use your connected MorphFolio GitHub App.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">No second App or installation is needed. Update the existing MorphFolio App installation to approve Contents write access once, then choose a repository already available to that installation.</p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={loadRepositories} disabled={loading} className="secondary-button">{loading ? "Checking permissions…" : "Load connected repositories"}</button>
          </div>
          {repositories.length > 0 && (
            <div className="mt-6 border-t border-line pt-6">
              <label htmlFor="destination-repository" className="text-sm font-semibold">Destination repository</label>
              <select id="destination-repository" value={selectedRepository} onChange={(event) => setSelectedRepository(event.target.value)} className="form-input mt-2 w-full">
                <option value="">Choose a repository</option>
                {repositories.map((repository) => (
                  <option key={repository.id} value={repository.id}>{repository.fullName} · {repository.visibility}</option>
                ))}
              </select>
              <p className="mt-2 text-xs text-muted">Only repositories returned by this verified installation are selectable.</p>
              <button type="button" onClick={saveTarget} disabled={saving || !selectedRepository} className="primary-button mt-4">{saving ? "Saving destination…" : "Save publishing destination"}</button>
            </div>
          )}
          {error && <p role="alert" className="notice-error mt-5">{error}</p>}
        </section>
      )}
      <section className="surface-card p-6 sm:p-8">
        <p className="eyebrow">Safety model</p>
        <ul className="mt-3 space-y-2 text-sm leading-6 text-muted">
          <li>• Repository sync continues using a Contents-read token.</li>
          <li>• Publishing requests a short-lived Contents-write token scoped to this destination repository only.</li>
          <li>• Publishing is restricted to a dedicated <code>morphfolio-site</code> branch.</li>
          <li>• MorphFolio refuses to take over a branch without its ownership marker.</li>
          <li>• The default branch and unrelated repositories are never modified.</li>
          <li>• No publish operation runs during repository connection.</li>
        </ul>
      </section>
    </div>
  );
}
