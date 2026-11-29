"use client";

import { useState } from "react";
import { ArrowRight, Mail, ShieldCheck } from "lucide-react";

export function EmailSignInForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("sending");
    setMessage("");
    try {
      const response = await fetch("/api/auth/email/request", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not request a sign-in link.");
      setStatus("sent");
      setMessage(result.message || "Check your inbox for a secure sign-in link.");
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Could not request a sign-in link.");
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-5">
      <div>
        <label htmlFor="owner-email" className="mb-2 block text-sm font-semibold">Email address</label>
        <div className="relative">
          <Mail size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input id="owner-email" name="email" type="email" autoComplete="email" required maxLength={320}
            value={email} onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com" className="form-input !pl-11" />
        </div>
      </div>
      <button type="submit" disabled={status === "sending"} className="primary-button w-full disabled:cursor-wait disabled:opacity-60">
        {status === "sending" ? "Sending secure link…" : "Continue with email"}
        <ArrowRight size={16} aria-hidden="true" />
      </button>
      {message ? <p role={status === "error" ? "alert" : "status"} className={status === "error" ? "notice-error" : "notice-success"}>{message}</p> : null}
      <p className="flex items-start gap-2 text-xs leading-6 text-muted"><ShieldCheck size={15} className="mt-1 shrink-0" aria-hidden="true" />Only the configured owner email can access this private dashboard. Sign-in links expire after 10 minutes and work once.</p>
    </form>
  );
}
