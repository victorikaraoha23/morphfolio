"use client";

import { useState } from "react";
import { ArrowRight, Mail, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";

export function EmailSignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "checking" | "error">("idle");
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("checking");
    setMessage("");
    try {
      const response = await fetch("/api/auth/email/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Owner sign-in failed.");
      router.replace(result.redirectTo || "/owner");
      router.refresh();
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Owner sign-in failed.");
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-5">
      <div>
        <label htmlFor="owner-email" className="mb-2 block text-sm font-semibold">Owner email address</label>
        <div className="relative">
          <Mail size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input id="owner-email" name="email" type="email" autoComplete="email" required maxLength={320}
            value={email} onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com" className="form-input !pl-11" />
        </div>
      </div>
      <button type="submit" disabled={status === "checking"} className="primary-button w-full disabled:cursor-wait disabled:opacity-60">
        {status === "checking" ? "Checking email…" : "Continue"}
        <ArrowRight size={16} aria-hidden="true" />
      </button>
      {message ? <p role="alert" className="notice-error">{message}</p> : null}
      <p className="flex items-start gap-2 text-xs leading-6 text-muted"><ShieldCheck size={15} className="mt-1 shrink-0" aria-hidden="true" />Pilot access is limited to the configured owner email. No email is sent.</p>
    </form>
  );
}
