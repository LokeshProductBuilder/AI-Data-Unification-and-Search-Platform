function Bar({ className }: { className: string }) {
  return (
    <div className={`relative overflow-hidden rounded bg-bg-overlay ${className}`}>
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/5 to-transparent motion-reduce:animate-none" />
    </div>
  );
}

const SUBJECT_WIDTHS = ["w-3/5", "w-2/5", "w-4/5", "w-1/2", "w-2/3"];

/** Placeholder rows matching the inbox layout. */
export function InboxSkeleton({ rows }: { rows: number }) {
  return (
    <div role="status" className="divide-y divide-border-subtle">
      <span className="sr-only">Loading emails…</span>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-9 items-center gap-3 px-4">
          <Bar className="h-4 w-14 shrink-0" />
          <Bar className="h-3 w-24 shrink-0 sm:w-44" />
          <div className="min-w-0 flex-1">
            <Bar className={`h-3 ${SUBJECT_WIDTHS[i % SUBJECT_WIDTHS.length]}`} />
          </div>
          <Bar className="h-3 w-12 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/** Placeholder for an open message. */
export function MessageSkeleton() {
  return (
    <div role="status" className="space-y-4 px-5 py-4">
      <span className="sr-only">Loading message…</span>
      <Bar className="h-4 w-14" />
      <Bar className="h-6 w-3/4" />
      <div className="space-y-2.5 border-y border-border-subtle py-3">
        <Bar className="h-3 w-1/2" />
        <Bar className="h-3 w-2/5" />
        <Bar className="h-3 w-1/3" />
      </div>
      <div className="space-y-2.5">
        <Bar className="h-3 w-full" />
        <Bar className="h-3 w-11/12" />
        <Bar className="h-3 w-4/5" />
      </div>
    </div>
  );
}

/** Placeholder for the whole dashboard below the top bar. */
export function DashboardSkeleton() {
  return (
    <>
      <div className="border-b border-border bg-bg-subtle px-4 py-2.5">
        <Bar className="h-8 w-72 max-w-full" />
      </div>
      <div className="border-b border-border bg-bg-subtle px-4 py-3">
        <Bar className="h-12 w-full" />
      </div>
      <div className="border-b border-border px-4 py-2.5">
        <Bar className="h-7 w-32" />
      </div>
      <InboxSkeleton rows={12} />
    </>
  );
}
