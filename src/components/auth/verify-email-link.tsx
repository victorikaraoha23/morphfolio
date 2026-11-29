"use client";

import { useState } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";

export function VerifyEmailLink({ token }: { token: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirm() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/auth/email/verify", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "This sign-in link could not be verified.");
      router.replace(result.redirectTo || "/owner");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "This sign-in link could not be verified.");
      setBusy(false);
    }
  }

  return <div className="mt-8 space-y-4">
    <button type="button" onClick={() => void confirm()} disabled={busy} className="primary-button w-full disabled:opacity-60">
      {busy ? "Verifying…" : "Continue to dashboard"} <ArrowRight size={16} />
    </button>
    {error ? <p className="notice-error" role="alert">{error}</p> : null}
    <p className="flex items-start gap-2 text-xs leading-6 text-muted"><ShieldCheck size={15} className="mt-1 shrink-0" />This confirmation prevents automated email security scanners from using your one-time link.</p>
  </div>;
}
