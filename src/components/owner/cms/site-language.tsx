"use client";

import { useState } from "react";

type Locale = "en" | "fr" | "es";

export function SiteLanguage({ initialLocale }: { initialLocale: Locale }) {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  async function update(next: Locale) {
    setLocale(next);
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/owner/cms/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale: next })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Language could not be saved.");
      setMessage("Saved. Publish again to update your live website.");
    } catch (error) {
      setLocale(locale);
      setMessage(error instanceof Error ? error.message : "Language could not be saved.");
    } finally { setSaving(false); }
  }
  return <section className="surface-card mb-6 flex flex-wrap items-center justify-between gap-4 p-5">
    <div><h2 className="text-sm font-bold">Website language</h2><p className="mt-1 text-xs text-muted">Choose the language for built-in website labels. Your own writing stays as you entered it.</p><p className="mt-1 text-xs text-muted" aria-live="polite">{saving ? "Saving…" : message}</p></div>
    <select aria-label="Website language" value={locale} disabled={saving} onChange={event => update(event.target.value as Locale)} className="rounded-xl border border-line bg-[var(--surface)] px-3 py-2 text-sm">
      <option value="en">English</option><option value="fr">Français</option><option value="es">Español</option>
    </select>
  </section>;
}
