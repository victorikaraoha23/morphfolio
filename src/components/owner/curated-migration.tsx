"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CircleAlert, RefreshCw, ShieldCheck } from "lucide-react";
import { requestJson } from "@/lib/api/client";

type MigrationProject = {
  slug: string;
  name: string;
  expectedRepository: string;
  repository: { id: string; fullName: string; visibility: string } | null;
  eligible: boolean;
  status: "not_in_inventory" | "ineligible" | "migrated" | "needs_migration" | "ready";
  linkedProjectSlug: string | null;
};

const statusLabels: Record<MigrationProject["status"], string> = {
  not_in_inventory: "Repository not found in the connected account",
  ineligible: "Repository is not currently eligible",
  migrated: "Already in your portfolio CMS",
  needs_migration: "GitHub project exists; portfolio entry is missing",
  ready: "Ready to import"
};

export function CuratedMigration() {
  const [projects, setProjects] = useState<MigrationProject[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(false);
  const [portfolioConfigured, setPortfolioConfigured] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setError("");
    try {
      const result = await requestJson<{ connected: boolean; portfolioConfigured?: boolean; projects: MigrationProject[] }>("/api/owner/curated-migration", { cache: "no-store" }, "Could not load migration status.");
      setConnected(Boolean(result.connected));
      setPortfolioConfigured(Boolean(result.portfolioConfigured));
      setProjects(result.projects ?? []);
      setSelected((current) => current.filter((slug) =>
        (result.projects ?? []).some((item: MigrationProject) => item.slug === slug &&
          item.eligible && item.status !== "migrated")));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load migration status.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    let active = true;
    requestJson<{ connected: boolean; portfolioConfigured?: boolean; projects: MigrationProject[] }>("/api/owner/curated-migration", { cache: "no-store" }, "Could not load migration status.")
      .then((result) => {
        if (active) {
          setConnected(Boolean(result.connected));
          setPortfolioConfigured(Boolean(result.portfolioConfigured));
          setProjects(result.projects ?? []);
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load migration status.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  function toggle(slug: string) {
    setSelected((current) => current.includes(slug)
      ? current.filter((item) => item !== slug)
      : [...current, slug]);
  }

  async function migrate() {
    if (!selected.length) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await requestJson<{ results: Array<{ status: string }> }>("/api/owner/curated-migration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slugs: selected })
      }, "Import failed.");
      const imported = (result.results ?? []).filter((item) => item.status === "migrated").length;
      const unchanged = (result.results ?? []).filter((item) => item.status === "already_migrated").length;
      const failed = (result.results ?? []).filter((item) => item.status === "failed").length;
      setNotice(`${imported} project(s) imported. ${unchanged} already existed and were left unchanged. ${failed} failed; resolve the issue and retry.`);
      setSelected([]);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Import failed.");
    } finally { setBusy(false); }
  }

  if (loading) return <div className="surface-card mt-10 p-6 text-sm text-muted">Checking repository identities…</div>;
  if (!connected) return <section className="surface-card mt-10 p-6 sm:p-8">
    <h2 className="text-xl font-bold">GitHub App is not connected</h2>
    <p className="mt-2 text-sm leading-7 text-muted">Connect the owner GitHub App and synchronize repository inventory before importing projects.</p>
    <a href="/api/github/install" className="primary-button mt-5">Connect GitHub</a>
  </section>;
  if (!portfolioConfigured) return <section className="surface-card mt-10 p-6 sm:p-8">
    <h2 className="text-xl font-bold">Portfolio setup is incomplete</h2>
    <p className="mt-2 text-sm leading-7 text-muted">Finish setting up your portfolio before importing these project entries.</p>
  </section>;

  return <section className="mt-10 space-y-5">
    <div className="surface-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
      <div>
        <p className="text-2xl font-bold tabular-nums">{projects.filter((item) => item.status === "migrated").length} / {projects.length}</p>
        <p className="text-xs text-muted">Projects imported into your portfolio</p>
      </div>
      <button type="button" onClick={() => void refresh()} className="secondary-button" disabled={busy}>
        <RefreshCw size={14} /> Refresh status
      </button>
    </div>

    <div className="space-y-3">
      {projects.map((project) => {
        const selectable = project.eligible && project.status !== "migrated";
        return <label key={project.slug} className="surface-card flex cursor-pointer items-start gap-4 p-4 sm:p-5">
          <input type="checkbox" className="mt-1 size-4 accent-[var(--color-primary)]"
            checked={selected.includes(project.slug)} disabled={!selectable || busy}
            onChange={() => toggle(project.slug)} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2 font-semibold">
              {project.name}
              {project.status === "migrated" ? <CheckCircle2 size={16} className="text-brand" /> : null}
            </span>
            <span className="mt-1 block break-all text-xs text-muted">{project.repository?.fullName ?? project.expectedRepository}</span>
            <span className="mt-2 block text-xs text-muted">{statusLabels[project.status]}</span>
            {project.linkedProjectSlug && project.linkedProjectSlug !== project.slug
              ? <span className="mt-1 block text-xs text-muted">Existing GitHub project URL: {project.linkedProjectSlug}. The curated portfolio URL remains unchanged.</span>
              : null}
          </span>
        </label>;
      })}
    </div>

    <div className="surface-card flex items-start gap-3 p-4 text-sm leading-6 text-muted">
      <ShieldCheck size={18} className="mt-0.5 shrink-0 text-brand" />
      <p>This imports your existing project descriptions and case-study details into the portfolio editor, linked to each verified GitHub repository. Existing edited portfolio entries are never overwritten on retry. This does not publish a new website or change GitHub repository files; review your portfolio and publish separately when ready.</p>
    </div>

    {error ? <p role="alert" className="notice-error flex items-center gap-2"><CircleAlert size={16} />{error}</p> : null}
    {notice ? <p role="status" className="notice-success">{notice}</p> : null}

    <button type="button" onClick={() => void migrate()} disabled={!selected.length || busy}
      className="primary-button w-full sm:w-auto">
      {busy ? "Importing…" : `Import ${selected.length} selected project(s)`}
    </button>
  </section>;
}
