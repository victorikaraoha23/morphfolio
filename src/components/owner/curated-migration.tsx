"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, CircleAlert, RefreshCw, ShieldCheck } from "lucide-react";

type MigrationProject = {
  slug: string;
  name: string;
  expectedRepository: string;
  repository: { id: string; fullName: string; visibility: string } | null;
  eligible: boolean;
  status: "not_in_inventory" | "ineligible" | "published" | "needs_migration" | "ready";
  linkedProjectSlug: string | null;
};

const statusLabels: Record<MigrationProject["status"], string> = {
  not_in_inventory: "Not in repository inventory",
  ineligible: "Not eligible for public publication",
  published: "Already migrated and published",
  needs_migration: "Existing project needs migration",
  ready: "Ready to migrate"
};

export function CuratedMigration() {
  const [projects, setProjects] = useState<MigrationProject[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/owner/curated-migration", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load migration status.");
      setConnected(Boolean(result.connected));
      setProjects(result.projects ?? []);
      setSelected((current) => current.filter((slug) =>
        (result.projects ?? []).some((item: MigrationProject) => item.slug === slug &&
          item.eligible && item.status !== "published")));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load migration status.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/owner/curated-migration", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Could not load migration status.");
        if (active) {
          setConnected(Boolean(result.connected));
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
      const response = await fetch("/api/owner/curated-migration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slugs: selected })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Migration failed.");
      const published = (result.results ?? []).filter((item: { status: string }) => item.status === "published").length;
      const failed = (result.results ?? []).filter((item: { status: string }) => item.status === "failed").length;
      setNotice(`${published} project(s) migrated and published. ${failed} failed; inspect their status and retry after resolving the issue.`);
      setSelected([]);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Migration failed.");
    } finally { setBusy(false); }
  }

  if (loading) return <div className="surface-card mt-10 p-6 text-sm text-muted">Checking repository identities…</div>;
  if (!connected) return <section className="surface-card mt-10 p-6 sm:p-8">
    <h2 className="text-xl font-bold">GitHub App is not connected</h2>
    <p className="mt-2 text-sm leading-7 text-muted">Connect the owner GitHub App and synchronize repository inventory before migrating curated projects.</p>
    <a href="/api/github/install" className="primary-button mt-5">Connect GitHub</a>
  </section>;

  return <section className="mt-10 space-y-5">
    <div className="surface-card flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
      <div>
        <p className="text-2xl font-bold tabular-nums">{projects.filter((item) => item.status === "published").length} / {projects.length}</p>
        <p className="text-xs text-muted">Curated projects migrated</p>
      </div>
      <button type="button" onClick={() => void refresh()} className="secondary-button" disabled={busy}>
        <RefreshCw size={14} /> Refresh status
      </button>
    </div>

    <div className="space-y-3">
      {projects.map((project) => {
        const selectable = project.eligible && project.status !== "published";
        return <label key={project.slug} className="surface-card flex cursor-pointer items-start gap-4 p-4 sm:p-5">
          <input
            type="checkbox"
            className="mt-1 size-4 accent-[var(--color-primary)]"
            checked={selected.includes(project.slug)}
            disabled={!selectable || busy}
            onChange={() => toggle(project.slug)}
          />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2 font-semibold">
              {project.name}
              {project.status === "published" ? <CheckCircle2 size={16} className="text-brand" /> : null}
            </span>
            <span className="mt-1 block break-all text-xs text-muted">{project.repository?.fullName ?? project.expectedRepository}</span>
            <span className="mt-2 block text-xs text-muted">{statusLabels[project.status]}</span>
            {project.linkedProjectSlug && project.linkedProjectSlug !== project.slug
              ? <span className="mt-1 block text-xs text-muted">Existing database slug: {project.linkedProjectSlug} — migration will preserve the curated URL.</span>
              : null}
          </span>
        </label>;
      })}
    </div>

    <div className="surface-card flex items-start gap-3 p-4 text-sm leading-6 text-muted">
      <ShieldCheck size={18} className="mt-0.5 shrink-0 text-brand" />
      <p>Migration publishes owner-authored portfolio content, records your approval, preserves stable slugs and detailed case-study content, and disables automatic AI publication for these curated projects. It does not write to GitHub repositories.</p>
    </div>

    {error ? <p role="alert" className="notice-error flex items-center gap-2"><CircleAlert size={16} />{error}</p> : null}
    {notice ? <p role="status" className="notice-success">{notice}</p> : null}

    <button type="button" onClick={() => void migrate()} disabled={!selected.length || busy}
      className="primary-button w-full sm:w-auto">
      {busy ? "Migrating…" : `Approve migration and publish ${selected.length} selected`}
    </button>
  </section>;
}
