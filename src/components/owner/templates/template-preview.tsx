"use client";

export function TemplatePreview({ html, revisionNumber }: { html: string; revisionNumber: number }) {
  return (
    <section className="surface-card overflow-hidden">
      <div className="border-b border-line p-4 sm:px-5">
        <p className="text-sm font-bold">Your portfolio website</p>
        <p className="mt-1 text-xs text-muted">Responsive preview · saved revision {revisionNumber}</p>
      </div>
      <div className="bg-[#e9e7e2] p-3 sm:p-5 lg:p-7">
        <div className="mx-auto w-full overflow-hidden rounded-xl border border-[#d7d4ce] bg-white shadow-xl">
          <iframe title="Portfolio website responsive preview" srcDoc={html} sandbox="" loading="eager" className="block h-[760px] w-full border-0 bg-white sm:h-[900px]" />
        </div>
      </div>
      <p className="border-t border-line px-4 py-3 text-[11px] leading-5 text-muted">The preview adapts to the available screen width, so you can inspect the mobile or desktop layout naturally. Your published website remains responsive on visitors’ devices. External links are sandboxed here.</p>
    </section>
  );
}
