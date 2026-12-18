"use client";

import { useMemo, useState } from "react";
import { Check, LoaderCircle, Pencil, Plus, Trash2, X } from "lucide-react";

type CmsRecord = Record<string, unknown> & { id: string };
type Field = {
  name: string;
  label: string;
  type?: "text" | "url" | "date" | "textarea" | "checkbox" | "select" | "json";
  placeholder?: string;
  nullable?: boolean;
  number?: boolean;
  options?: Array<{ value: string; label: string }>;
};
type CollectionProps = {
  endpoint: string;
  title: string;
  description: string;
  records: CmsRecord[];
  fields: Field[];
  empty: string;
};

const inputClass = "mt-1.5 min-h-11 w-full rounded-xl border border-line bg-background px-3 py-2 text-sm outline-none transition focus:border-brand";
const checkboxClass = "size-4 accent-[var(--brand)]";

function CollectionEditor({ endpoint, title, description, records, fields, empty }: CollectionProps) {
  const [items, setItems] = useState(records);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const defaults = useMemo(() => Object.fromEntries(fields.map((field) => [
    field.name,
    field.type === "checkbox" ? false : field.type === "json" ? "{}" : ""
  ])), [fields]);

  function startCreate() {
    setEditingId(null);
    setValues(defaults);
    setError("");
    setNotice("");
  }

  function startEdit(item: CmsRecord) {
    const next: Record<string, string | boolean> = {};
    for (const field of fields) {
      const value = item[field.name];
      next[field.name] = field.type === "checkbox"
        ? Boolean(value)
        : field.type === "json"
          ? JSON.stringify(value ?? {}, null, 2)
          : value == null ? "" : String(value);
    }
    setEditingId(item.id);
    setValues(next);
    setError("");
    setNotice("");
  }

  function payload() {
    const result: Record<string, unknown> = {};
    for (const field of fields) {
      const value = values[field.name];
      if (field.type === "checkbox") result[field.name] = Boolean(value);
      else if (field.type === "json") {
        try { result[field.name] = JSON.parse(String(value || "{}")); }
        catch { throw new Error(field.label + " must contain valid JSON."); }
      } else if (field.number) result[field.name] = value === "" ? 0 : Number(value);
      else if (field.nullable && value === "") result[field.name] = null;
      else result[field.name] = value;
    }
    return result;
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(editingId ? endpoint + "/" + editingId : endpoint, {
        method: editingId ? "PATCH" : "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload())
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The record could not be saved.");
      const saved = data[title.toLowerCase().replace(/s$/, "")] ?? data[title.toLowerCase()] ?? Object.values(data).find((value) => value && typeof value === "object" && "id" in value) as CmsRecord | undefined;
      if (saved && typeof saved === "object" && "id" in saved) {
        setItems((current) => editingId
          ? current.map((item) => item.id === editingId ? saved as CmsRecord : item)
          : [...current, saved as CmsRecord]);
      } else {
        const refreshed = await fetch(endpoint);
        const refreshedData = await refreshed.json();
        const key = Object.keys(refreshedData)[0];
        if (refreshed.ok && Array.isArray(refreshedData[key])) setItems(refreshedData[key]);
      }
      setNotice(editingId ? "Changes saved." : "Item added.");
      setEditingId(null);
      setValues(defaults);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The record could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this item? This cannot be undone.")) return;
    setBusyId(id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(endpoint + "/" + id, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "The item could not be deleted.");
      setItems((current) => current.filter((item) => item.id !== id));
      if (editingId === id) startCreate();
      setNotice("Item deleted.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The item could not be deleted.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="surface-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="eyebrow">Content collection</p><h2 className="mt-1 text-lg font-bold">{title} <span className="ml-1 text-sm font-medium text-muted">{items.length}</span></h2><p className="mt-1 max-w-2xl text-xs leading-5 text-muted">{description}</p></div>
        <button type="button" onClick={startCreate} className="secondary-button !min-h-9 !px-3 !text-xs"><Plus size={14} />Add</button>
      </div>

      {(editingId !== null || values && Object.keys(values).length > 0) ? (
        <form onSubmit={save} className="mt-5 rounded-2xl border border-line bg-background/70 p-4">
          <div className="mb-4 flex items-center justify-between"><p className="text-sm font-semibold">{editingId ? "Edit item" : "New item"}</p><button type="button" onClick={() => { setEditingId(null); setValues({}); }} className="text-muted hover:text-foreground" aria-label="Close editor"><X size={16} /></button></div>
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map((field) => <label key={field.name} className={field.type === "textarea" || field.type === "json" || field.type === "checkbox" ? "sm:col-span-2 block text-xs font-semibold" : "block text-xs font-semibold"}>
              {field.type === "checkbox" ? <span className="flex items-center gap-2"><input type="checkbox" checked={Boolean(values[field.name])} onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.checked }))} className={checkboxClass} />{field.label}</span> : field.label}
              {field.type === "textarea" || field.type === "json" ? <textarea rows={field.type === "json" ? 5 : 3} value={String(values[field.name] ?? "")} onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))} className={inputClass + " resize-y"} placeholder={field.placeholder} /> : field.type === "select" ? <select value={String(values[field.name] ?? "")} onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))} className={inputClass}>{field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select> : field.type === "checkbox" ? null : <input type={field.type || "text"} value={String(values[field.name] ?? "")} onChange={(event) => setValues((current) => ({ ...current, [field.name]: event.target.value }))} className={inputClass} placeholder={field.placeholder} /> }
            </label>)}
          </div>
          <div className="mt-4 flex justify-end gap-2"><button type="button" onClick={() => { setEditingId(null); setValues({}); }} className="secondary-button"><X size={14} />Cancel</button><button type="submit" disabled={saving} className="primary-button">{saving ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />}{editingId ? "Save changes" : "Add item"}</button></div>
        </form>
      ) : null}

      {items.length ? <div className="mt-4 divide-y divide-line">{items.map((item) => {
        const summary = fields.slice(0, 3).map((field) => String(item[field.name] ?? "")).filter(Boolean).join(" · ");
        return <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"><div className="min-w-0"><p className="truncate text-sm font-semibold">{summary || "Untitled item"}</p><p className="mt-0.5 text-[11px] text-muted">{fields.find((field) => field.type === "checkbox" && item[field.name])?.label || "Portfolio content"}</p></div><div className="flex shrink-0 gap-2"><button type="button" onClick={() => startEdit(item)} className="secondary-button !min-h-8 !px-2.5 !text-xs"><Pencil size={12} />Edit</button><button type="button" onClick={() => void remove(item.id)} disabled={busyId === item.id} className="secondary-button !min-h-8 !px-2.5 !text-xs !text-negative">{busyId === item.id ? <LoaderCircle size={12} className="animate-spin" /> : <Trash2 size={12} />}Delete</button></div></article>;
      })}</div> : <p className="mt-4 rounded-xl border border-dashed border-line px-4 py-5 text-center text-xs text-muted">{empty}</p>}
      {(error || notice) ? <p role={error ? "alert" : "status"} className={error ? "notice-error mt-4" : "mt-4 rounded-xl border border-positive/20 bg-positive/5 px-4 py-3 text-xs text-positive"}>{error || notice}</p> : null}
    </section>
  );
}

export function ContentManager({
  experiences, educations, skills, socialLinks, pages, sections
}: {
  experiences: CmsRecord[];
  educations: CmsRecord[];
  skills: CmsRecord[];
  socialLinks: CmsRecord[];
  pages: CmsRecord[];
  sections: CmsRecord[];
}) {
  const pageOptions = [{ value: "", label: "Choose a page" }, ...pages.map((page) => ({ value: page.id, label: String(page.title ?? page.slug) }))];
  return (
    <div className="space-y-5">
      <div><p className="eyebrow">More portfolio content</p><h2 className="mt-1 text-xl font-bold">Build out your story.</h2><p className="mt-1 text-sm text-muted">Manage the experience, credentials, skills, links and page structure shown in your portfolio.</p></div>
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <CollectionEditor endpoint="/api/owner/cms/experience" title="Experience" description="Roles, organizations and career history." records={experiences} empty="No experience entries yet." fields={[
          { name: "organization", label: "Organization" }, { name: "role", label: "Role" },
          { name: "location", label: "Location", nullable: true }, { name: "startDate", label: "Start date", type: "date", nullable: true },
          { name: "endDate", label: "End date", type: "date", nullable: true }, { name: "isCurrent", label: "I currently work here", type: "checkbox" },
          { name: "description", label: "Description", type: "textarea", nullable: true }, { name: "sortOrder", label: "Display order", number: true }
        ]} />
        <CollectionEditor endpoint="/api/owner/cms/education" title="Education" description="Education, qualifications and credentials." records={educations} empty="No education entries yet." fields={[
          { name: "institution", label: "Institution" }, { name: "qualification", label: "Qualification" },
          { name: "fieldOfStudy", label: "Field of study", nullable: true }, { name: "startDate", label: "Start date", type: "date", nullable: true },
          { name: "endDate", label: "End date", type: "date", nullable: true }, { name: "credentialUrl", label: "Credential URL", type: "url", nullable: true },
          { name: "description", label: "Description", type: "textarea", nullable: true }, { name: "sortOrder", label: "Display order", number: true }
        ]} />
        <CollectionEditor endpoint="/api/owner/cms/skills" title="Skills" description="Group skills by discipline and proficiency." records={skills} empty="No skills added yet." fields={[
          { name: "name", label: "Skill" }, { name: "category", label: "Category" },
          { name: "proficiency", label: "Proficiency", type: "select", options: [{ value: "working_knowledge", label: "Working knowledge" }, { value: "proficient", label: "Proficient" }, { value: "currently_learning", label: "Currently learning" }] },
          { name: "sortOrder", label: "Display order", number: true }
        ]} />
        <CollectionEditor endpoint="/api/owner/cms/social-links" title="Social links" description="Public profiles and contact destinations." records={socialLinks} empty="No social links added yet." fields={[
          { name: "platform", label: "Platform" }, { name: "label", label: "Display label", nullable: true },
          { name: "url", label: "URL", type: "url" }, { name: "sortOrder", label: "Display order", number: true }
        ]} />
        <CollectionEditor endpoint="/api/owner/cms/pages" title="Pages" description="Create the pages and sections that appear in your generated static site. Save a CMS snapshot, preview it under Templates, then publish it through GitHub Pages." records={pages} empty="Create your first page." fields={[
          { name: "title", label: "Page title" }, { name: "slug", label: "URL slug" },
          { name: "pageType", label: "Page type", type: "select", options: ["home", "about", "projects", "resume", "contact", "custom"].map((value) => ({ value, label: value.replaceAll("_", " ") })) },
          { name: "description", label: "Meta description", nullable: true }, { name: "isVisible", label: "Visible in navigation", type: "checkbox" },
          { name: "sortOrder", label: "Display order", number: true }
        ]} />
        <CollectionEditor endpoint="/api/owner/cms/sections" title="Sections" description="Arrange reusable content sections on a page. Create a page first." records={sections} empty="No sections configured yet." fields={[
          { name: "pageId", label: "Page", type: "select", options: pageOptions },
          { name: "sectionKey", label: "Section key" }, { name: "sectionType", label: "Section type", type: "select", options: ["hero", "about", "featured_projects", "projects_grid", "experience", "education", "skills", "services", "social_links", "contact_cta", "faq"].map((value) => ({ value, label: value.replaceAll("_", " ") })) },
          { name: "config", label: "Section configuration (JSON)", type: "json" },
          { name: "isVisible", label: "Visible", type: "checkbox" }, { name: "sortOrder", label: "Display order", number: true }
        ]} />
      </div>
    </div>
  );
}
