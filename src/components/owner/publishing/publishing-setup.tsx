"use client";

import { useCallback, useEffect, useState } from "react";
import { requestJson } from "@/lib/api/client";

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


export function PublishingSetup({ initialTarget }: { initialTarget: SavedTarget | null }) {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [installation, setInstallation] = useState<Installation | null>(null);
  const [selectedRepository, setSelectedRepository] = useState("");
  const [loading, setLoading] = useState(!initialTarget);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [target, setTarget] = useState(initialTarget);

  const requestRepositories = useCallback(() =>
    requestJson<{ repositories?: Repository[]; installation?: Installation }>(
      "/api/owner/publishing/repositories",
      { method: "GET", cache: "no-store", headers: { Accept: "application/json" } },
      "Could not verify the GitHub installation."
    ), []);

  const handleRepositoriesLoaded = useCallback((result: { repositories?: Repository[]; installation?: Installation }) => {
    setRepositories(result.repositories ?? []);
    setInstallation(result.installation ?? null);
    if (!result.repositories?.length) {
      setError("No eligible repositories are currently available. If you just created one, grant the existing MorphFolio App access to it, then refresh this list.");
    } else {
      setError("");
    }
  }, []);

  const handleRepositoriesError = useCallback((cause: unknown) => {
    setError(cause instanceof Error ? cause.message : "Could not load repositories.");
  }, []);

  const loadRepositories = useCallback(() => {
    setError("");
    setRepositories([]);
    setSelectedRepository("");
    setLoading(true);
    void requestRepositories()
      .then(handleRepositoriesLoaded)
      .catch(handleRepositoriesError)
      .finally(() => setLoading(false));
  }, [requestRepositories, handleRepositoriesLoaded, handleRepositoriesError]);

  useEffect(() => {
    if (!target) {
      void requestRepositories()
        .then(handleRepositoriesLoaded)
        .catch(handleRepositoriesError)
        .finally(() => setLoading(false));
    }
  }, [target, requestRepositories, handleRepositoriesLoaded, handleRepositoriesError]);

  async function saveTarget() {
    setError("");
    const repositoryId = Number(selectedRepository);
    if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) {
      setError("Choose a location before continuing.");
      return;
    }
    setSaving(true);
    try {
      const result = await requestJson<{ target?: SavedTarget }>("/api/owner/publishing/repositories", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ repositoryId })
      }, "Could not save the destination repository.");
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
          <p className="eyebrow">Website connected</p>
          <h2 className="mt-2 text-xl font-bold">Your website location is connected.</h2>
          <a className="mt-2 inline-block text-sm text-brand underline" href={target.repositoryHtmlUrl} target="_blank" rel="noreferrer">View connected GitHub repository</a>
          <p className="mt-4 text-sm leading-6 text-muted">MorphFolio will put your website files here when you publish. Your other GitHub projects and code stay untouched.</p>
          <button type="button" onClick={() => setTarget(null)} className="secondary-button mt-4">Change website location</button>
        </section>
      ) : (
        <section className="surface-card p-6 sm:p-8">
          <p className="eyebrow">One-time setup</p>
          <h2 className="mt-2 text-xl font-bold">Choose a home for your website.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Choose a GitHub repository (a place to store your website files). MorphFolio keeps these files separate from your project code.</p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <a href="https://github.com/new" target="_blank" rel="noreferrer" className="secondary-button">Create a new GitHub repository ↗</a>
            {installation && <a href={`https://github.com/settings/installations/${installation.id}`} target="_blank" rel="noreferrer" className="text-sm text-brand underline">Give MorphFolio access if it is missing</a>}
          </div>
          <div className="mt-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label htmlFor="destination-repository" className="text-sm font-semibold">Choose where to store your website</label>
              <button type="button" onClick={loadRepositories} disabled={loading} className="text-sm font-semibold text-brand underline">
                {loading ? "Checking GitHub…" : "Refresh list"}
              </button>
            </div>
            {repositories.length > 0 ? <>
              <select id="destination-repository" value={selectedRepository} onChange={(event) => setSelectedRepository(event.target.value)} className="form-input mt-2 w-full">
                <option value="">Choose a location</option>
                {repositories.map((repository) => <option key={repository.id} value={repository.id}>{repository.fullName}</option>)}
              </select>
              <button type="button" onClick={saveTarget} disabled={saving || !selectedRepository} className="primary-button mt-4">
                {saving ? "Connecting…" : "Use this location"}
              </button>
            </> : <p className="mt-3 text-sm text-muted">{loading ? "Loading your repositories…" : "No repositories found. Create one on GitHub, give MorphFolio access, then refresh this list."}</p>}
            {error && <p role="alert" className="notice-error mt-4">{error}</p>}
          </div>
        </section>
      )}

      <details className="rounded-xl border border-line px-4 py-3">
        <summary className="cursor-pointer text-xs font-semibold text-muted">How GitHub access works</summary>
        <ul className="mt-3 space-y-2 text-xs leading-5 text-muted">
          <li>• Source repositories are read-only.</li>
          <li>• Publishing access is limited to the website repository you select.</li>
          <li>• MorphFolio updates a dedicated branch and leaves your default branch untouched.</li>
        </ul>
      </details>
    </div>
  );
}
