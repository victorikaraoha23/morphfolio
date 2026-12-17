"use client";

import { useState, type FormEvent } from "react";
import { Check, Code2, LoaderCircle, Pencil, Plus, Star, Trash2, X } from "lucide-react";

type Project = {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  description: string | null;
  category: string | null;
  status: string;
  technologies: string[];
  imageUrl: string | null;
  demoUrl: string | null;
  sourceUrl: string | null;
  featured: boolean;
  sortOrder: number;
};

type Draft = {
  title: string;
  slug: string;
  summary: string;
  description: string;
  category: string;
  status: "in_progress" | "completed" | "experimental" | "archived";
  technologies: string;
  imageUrl: string;
  demoUrl: string;
  sourceUrl: string;
  featured: boolean;
  sortOrder: number;
};

const emptyDraft: Draft = {
  title: "",
  slug: "",
  summary: "",
  description: "",
  category: "",
  status: "in_progress",
  technologies: "",
  imageUrl: "",
  demoUrl: "",
  sourceUrl: "",
  featured: false,
  sortOrder: 0
};

function toDraft(project: Project): Draft {
  return {
    title: project.title,
    slug: project.slug,
    summary: project.summary ?? "",
    description: project.description ?? "",
    category: project.category ?? "",
    status: project.status as Draft["status"],
    technologies: project.technologies.join(", "),
    imageUrl: project.imageUrl ?? "",
    demoUrl: project.demoUrl ?? "",
    sourceUrl: project.sourceUrl ?? "",
    featured: project.featured,
    sortOrder: project.sortOrder
  };
}

function payload(draft: Draft) {
  return {
    ...draft,
    technologies: draft.technologies.split(",").map((item) => item.trim()).filter(Boolean),
    summary: draft.summary || null,
    description: draft.description || null,
    category: draft.category || null,
    imageUrl: draft.imageUrl || null,
    demoUrl: draft.demoUrl || null,
    sourceUrl: draft.sourceUrl || null
  };
}

function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
}

export function ProjectManager({ initialProjects }: { initialProjects: Project[] }) {
  const [projects, setProjects] = useState(initialProjects);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [editDraft, setEditDraft] = useState<Draft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function updateDraft<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((current) => {
      const next = { ...current, [key]: value };
      if (key === "title" && !slugManuallyEdited) return { ...next, slug: slugify(String(value)) };
      return next;
    });
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/owner/cms/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload(draft))
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Project could not be created.");
      setProjects((current) => [...current, result.project].sort((a, b) => a.sortOrder - b.sortOrder));
      setDraft(emptyDraft);
      setSlugManuallyEdited(false);
      setNotice("Project added to your CMS.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Project could not be created.");
    } finally {
      setSaving(false);
    }
  }

  async function saveProject(projectId: string) {
    setBusyId(projectId);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/owner/cms/projects/" + projectId, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload(editDraft))
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Project could not be updated.");
      setProjects((current) => current.map((item) => item.id === projectId ? result.project : item).sort((a, b) => a.sortOrder - b.sortOrder));
      setEditingId(null);
      setNotice("Project changes saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Project could not be updated.");
    } finally {
      setBusyId(null);
    }
  }

  async function deleteProject(projectId: string) {
    if (!window.confirm("Delete this portfolio project? This does not delete its GitHub repository.")) return;
    setBusyId(projectId);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/owner/cms/projects/" + projectId, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Project could not be deleted.");
      setProjects((current) => current.filter((item) => item.id !== projectId));
      setNotice("Project removed from your portfolio CMS.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Project could not be deleted.");
    } finally {
      setBusyId(null);
    }
  }

  const inputClass = "mt-2 w-full rounded-xl border border-line bg-[var(--surface)] px-3.5 py-3 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15";
  const renderFields = (value: Draft, change: <K extends keyof Draft>(key: K, next: Draft[K]) => void, prefix: "new" | "edit") => (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block text-xs font-semibold">Project name
        <input required maxLength={160} value={value.title} onChange={(event) => change("title", event.target.value)} className={inputClass} placeholder="Project name" />
      </label>
      <label className="block text-xs font-semibold">URL slug
        <input required maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={value.slug} onChange={(event) => { if (prefix === "new") setSlugManuallyEdited(true); change("slug", event.target.value); }} className={inputClass} placeholder="project-name" />
      </label>
      <label className="block text-xs font-semibold">Category
        <input maxLength={80} value={value.category} onChange={(event) => change("category", event.target.value)} className={inputClass} placeholder="Developer tools, AI, web app…" />
      </label>
      <label className="block text-xs font-semibold">Status
        <select value={value.status} onChange={(event) => change("status", event.target.value as Draft["status"])} className={inputClass}>
          <option value="in_progress">In progress</option><option value="completed">Completed</option><option value="experimental">Experimental</option><option value="archived">Archived</option>
        </select>
      </label>
      <label className="block text-xs font-semibold sm:col-span-2">Short summary
        <input maxLength={280} value={value.summary} onChange={(event) => change("summary", event.target.value)} className={inputClass} placeholder="One clear sentence about what it does." />
      </label>
      <label className="block text-xs font-semibold sm:col-span-2">Description
        <textarea rows={4} maxLength={20000} value={value.description} onChange={(event) => change("description", event.target.value)} className={inputClass + " resize-y"} placeholder="Explain the problem, solution and your contribution." />
      </label>
      <label className="block text-xs font-semibold sm:col-span-2">Technologies
        <input value={value.technologies} onChange={(event) => change("technologies", event.target.value)} className={inputClass} placeholder="Next.js, TypeScript, PostgreSQL" />
      </label>
      <label className="block text-xs font-semibold">Live demo URL
        <input type="url" value={value.demoUrl} onChange={(event) => change("demoUrl", event.target.value)} className={inputClass} placeholder="https://..." />
      </label>
      <label className="block text-xs font-semibold">Source repository URL
        <input type="url" value={value.sourceUrl} onChange={(event) => change("sourceUrl", event.target.value)} className={inputClass} placeholder="https://github.com/..." />
      </label>
      <label className="block text-xs font-semibold sm:col-span-2">Project image URL
        <input type="url" value={value.imageUrl} onChange={(event) => change("imageUrl", event.target.value)} className={inputClass} placeholder="https://..." />
      </label>
      <label className="flex items-center gap-2 text-xs font-semibold sm:col-span-2">
        <input type="checkbox" checked={value.featured} onChange={(event) => change("featured", event.target.checked)} className="size-4 accent-[var(--brand)]" />
        Feature this project on the portfolio homepage
      </label>
    </div>
  );

  return (
    <section className="space-y-5">
      <div className="surface-card p-6 sm:p-7">
        <div className="flex items-start gap-3"><div className="grid size-10 place-items-center rounded-xl bg-brand/10 text-brand"><Plus size={18} /></div><div><p className="eyebrow">Content</p><h2 className="mt-1 text-xl font-bold">Add a project</h2><p className="mt-1 text-sm text-muted">Projects can be added manually. A GitHub repository is optional.</p></div></div>
        <form onSubmit={createProject} className="mt-6">
          {renderFields(draft, updateDraft, "new")}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
            <p className="text-xs text-muted">Manual content stays under your control.</p>
            <button type="submit" disabled={saving || !draft.title.trim() || !draft.slug.trim()} className="primary-button disabled:opacity-60">
              {saving ? <LoaderCircle size={15} className="animate-spin" /> : <Plus size={15} />} Add project
            </button>
          </div>
        </form>
      </div>

      <div className="surface-card p-6 sm:p-7">
        <div className="flex items-center justify-between gap-3"><div><p className="eyebrow">Portfolio content</p><h2 className="mt-1 text-xl font-bold">Your projects <span className="ml-1 text-sm font-medium text-muted">{projects.length}</span></h2></div><Code2 size={20} className="text-brand" /></div>
        {projects.length ? <div className="mt-5 divide-y divide-line">
          {projects.map((project) => <article key={project.id} className="py-5 first:pt-0 last:pb-0">
            {editingId === project.id ? <div>
              {renderFields(editDraft, (key, value) => setEditDraft((current) => ({ ...current, [key]: value })), "edit")}
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button type="button" onClick={() => setEditingId(null)} className="secondary-button"><X size={14} />Cancel</button>
                <button type="button" onClick={() => void saveProject(project.id)} disabled={busyId === project.id} className="primary-button">{busyId === project.id ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />}Save changes</button>
              </div>
            </div> : <div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{project.title}</h3>{project.featured ? <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 px-2 py-1 text-[10px] font-semibold text-brand"><Star size={10} />Featured</span> : null}</div><p className="mt-1 text-xs text-muted">/{project.slug} · {project.status.replaceAll("_", " ")}</p>{project.summary ? <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">{project.summary}</p> : null}<div className="mt-3 flex flex-wrap gap-1.5">{project.technologies.map((technology) => <span key={technology} className="rounded-full border border-line px-2.5 py-1 text-[10px] text-muted">{technology}</span>)}</div></div>
                <div className="flex shrink-0 gap-2"><button type="button" onClick={() => { setEditingId(project.id); setEditDraft(toDraft(project)); }} className="secondary-button !min-h-9 !px-3 !text-xs"><Pencil size={13} />Edit</button><button type="button" onClick={() => void deleteProject(project.id)} disabled={busyId === project.id} className="secondary-button !min-h-9 !px-3 !text-xs !text-negative"><Trash2 size={13} />Delete</button></div>
              </div>
            </div>}
          </article>)}
        </div> : <div className="mt-5 rounded-2xl border border-dashed border-line px-5 py-10 text-center"><Code2 size={24} className="mx-auto text-muted" /><p className="mt-3 text-sm font-semibold">No portfolio projects yet</p><p className="mt-1 text-xs text-muted">Add your first project above. You can connect GitHub content later.</p></div>}
      </div>

      {(error || notice) ? <p role={error ? "alert" : "status"} className={error ? "notice-error" : "rounded-xl border border-positive/20 bg-positive/5 px-4 py-3 text-sm text-positive"}>{error || notice}</p> : null}
    </section>
  );
}
