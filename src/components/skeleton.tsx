function Bar({ className }: { className: string }) {
  return (
    <div className={`relative overflow-hidden rounded bg-bg-overlay ${className}`}>
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/70 to-transparent" />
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
        <div key={i} className="flex h-[3.25rem] items-center gap-4 px-4 sm:px-5">
          <Bar className="h-4 w-24 shrink-0 sm:w-40" />
          <div className="min-w-0 flex-1">
            <Bar className={`h-4 ${SUBJECT_WIDTHS[i % SUBJECT_WIDTHS.length]}`} />
          </div>
          <Bar className="h-4 w-14 shrink-0" />
        </div>
      ))}
    </div>
  );
}

/** Placeholder for an open message. */
export function MessageSkeleton() {
  return (
    <div role="status" className="space-y-5 px-5 py-6 sm:px-8">
      <span className="sr-only">Loading message…</span>
      <Bar className="h-8 w-3/4" />
      <Bar className="h-5 w-1/2" />
      <div className="space-y-3 border-t border-border-subtle pt-6">
        <Bar className="h-4 w-full" />
        <Bar className="h-4 w-11/12" />
        <Bar className="h-4 w-4/5" />
      </div>
    </div>
  );
}

/** Placeholder for the whole dashboard below the top bar. */
export function DashboardSkeleton() {
  return (
    <>
      <div className="h-56 bg-accent" />
      <div className="shell py-8">
        <div className="rounded-2xl bg-bg-raised py-3">
          <InboxSkeleton rows={10} />
        </div>
      </div>
    </>
  );
}
