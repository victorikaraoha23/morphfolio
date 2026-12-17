"use client";

import { useEffect } from "react";
import Link from "next/link";

import "./globals.css";

export default function GlobalError({
  error,
  reset
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[global-error-boundary]", {
      digest: error.digest ?? null,
      name: error.name
    });
  }, [error]);

  return (
    <html lang="en">
      <body>
        <main className="shell flex min-h-screen flex-col items-start justify-center py-20">
          <p className="eyebrow">MorphFolio · Application error</p>
          <h1 className="mt-5 max-w-2xl text-4xl font-semibold tracking-[-.07em] sm:text-6xl">
            MorphFolio could not load this screen.
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted">
            This screen error does not itself change your saved portfolio data. Try loading the page again.
            If the problem continues, contact support and include the reference below.
          </p>
          {error.digest ? (
            <p className="mt-4 font-mono text-xs text-muted">Reference: {error.digest}</p>
          ) : null}
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={() => reset()} className="primary-button">
              Try again
            </button>
            <Link href="/" className="secondary-button">Back to MorphFolio</Link>
          </div>
        </main>
      </body>
    </html>
  );
}
