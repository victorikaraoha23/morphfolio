"use client";

import { useState, type FormEvent } from "react";
import { Check, LoaderCircle, Save } from "lucide-react";

type Profile = {
  displayName: string;
  headline: string | null;
  biography: string | null;
  location: string | null;
  avatarUrl: string | null;
  contactEmail: string | null;
  availability: "open_to_work" | "open_to_collaboration" | "not_available" | null;
};

const emptyProfile: Profile = {
  displayName: "",
  headline: "",
  biography: "",
  location: "",
  avatarUrl: "",
  contactEmail: "",
  availability: "open_to_collaboration"
};

export function ProfileEditor({ initialProfile }: { initialProfile: Profile | null }) {
  const [form, setForm] = useState<Profile>(initialProfile ?? emptyProfile);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function update<K extends keyof Profile>(key: K, value: Profile[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch("/api/owner/cms/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({\n          ...form,\n          headline: form.headline || null,\n          biography: form.biography || null,\n          location: form.location || null,\n          avatarUrl: form.avatarUrl || null,\n          contactEmail: form.contactEmail || null\n        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Profile could not be saved.");
      setForm({
        displayName: result.profile.displayName,
        headline: result.profile.headline,
        biography: result.profile.biography,
        location: result.profile.location,
        avatarUrl: result.profile.avatarUrl,
        contactEmail: result.profile.contactEmail,
        availability: result.profile.availability
      });
      setMessage("Profile saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Profile could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  const inputClass = "mt-2 w-full rounded-xl border border-line bg-[var(--surface)] px-3.5 py-3 text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/15";

  return (
    <form onSubmit={save} className="surface-card p-6 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="eyebrow">Identity</p><h2 className="mt-2 text-xl font-bold">Profile details</h2><p className="mt-1 text-sm text-muted">This is the identity information your portfolio template can display.</p></div>
        <span className="rounded-full border border-line px-3 py-1 text-[11px] font-semibold text-muted">Owner controlled</span>
      </div>

      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        <label className="block text-xs font-semibold">Display name
          <input required maxLength={120} value={form.displayName} onChange={(event) => update("displayName", event.target.value)} className={inputClass} placeholder="Your name" />
        </label>
        <label className="block text-xs font-semibold">Professional headline
          <input maxLength={180} value={form.headline ?? ""} onChange={(event) => update("headline", event.target.value)} className={inputClass} placeholder="Software Developer" />
        </label>
        <label className="block text-xs font-semibold">Location
          <input maxLength={120} value={form.location ?? ""} onChange={(event) => update("location", event.target.value)} className={inputClass} placeholder="City, Country" />
        </label>
        <label className="block text-xs font-semibold">Contact email
          <input type="email" maxLength={320} value={form.contactEmail ?? ""} onChange={(event) => update("contactEmail", event.target.value)} className={inputClass} placeholder="hello@example.com" />
        </label>
        <label className="block text-xs font-semibold sm:col-span-2">Profile image URL
          <input type="url" maxLength={2048} value={form.avatarUrl ?? ""} onChange={(event) => update("avatarUrl", event.target.value)} className={inputClass} placeholder="https://..." />
        </label>
        <label className="block text-xs font-semibold sm:col-span-2">Short biography
          <textarea rows={5} maxLength={8000} value={form.biography ?? ""} onChange={(event) => update("biography", event.target.value)} className={inputClass + " resize-y"} placeholder="Write a concise introduction about your work and interests." />
        </label>
        <label className="block text-xs font-semibold sm:col-span-2">Availability
          <select value={form.availability ?? "not_available"} onChange={(event) => update("availability", event.target.value as Profile["availability"])} className={inputClass}>
            <option value="open_to_collaboration">Open to collaborations</option>
            <option value="open_to_work">Open to work</option>
            <option value="not_available">Not currently available</option>
          </select>
        </label>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        <div aria-live="polite" className="text-xs">
          {error ? <span className="text-negative">{error}</span> : message ? <span className="inline-flex items-center gap-1.5 text-positive"><Check size={14} />{message}</span> : <span className="text-muted">Changes are private until published.</span>}
        </div>
        <button type="submit" disabled={saving || !form.displayName.trim()} className="primary-button disabled:cursor-not-allowed disabled:opacity-60">
          {saving ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />}
          {saving ? "Saving…" : "Save profile"}
        </button>
      </div>
    </form>
  );
}
