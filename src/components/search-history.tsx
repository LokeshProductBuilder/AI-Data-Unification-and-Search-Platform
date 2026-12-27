import type { SearchHistoryItem } from "@/types";

/** Saved and recent questions, shown under the empty search box. */
export function SearchHistory({
  searches,
  onPick,
  onToggleSaved,
  onRemove,
  onClearRecent,
}: {
  searches: SearchHistoryItem[];
  onPick: (query: string) => void;
  onToggleSaved: (search: SearchHistoryItem) => void;
  onRemove: (search: SearchHistoryItem) => void;
  onClearRecent: () => void;
}) {
  const groups = [
    { label: "Saved", items: searches.filter((s) => s.saved) },
    { label: "Recent", items: searches.filter((s) => !s.saved) },
  ];

  return (
    <div
      // Keep focus in the search box so clicking here doesn't close the list.
      onMouseDown={(e) => e.preventDefault()}
      className="absolute inset-x-4 top-full z-30 -mt-1 max-h-80 animate-fade-in overflow-y-auto rounded-lg border border-border-strong bg-bg-raised py-1.5 shadow-2xl"
    >
      {groups.map(
        ({ label, items }) =>
          items.length > 0 && (
            <section key={label} aria-label={`${label} searches`}>
              <div className="flex items-center justify-between px-3.5 py-1">
                <h3 className="font-mono text-2xs uppercase tracking-widest text-fg-subtle">
                  {label}
                </h3>
                {label === "Recent" && (
                  <button
                    type="button"
                    onClick={onClearRecent}
                    className="rounded px-1 font-mono text-2xs text-fg-subtle hover:text-fg"
                  >
                    Clear recent
                  </button>
                )}
              </div>
              <ul>
                {items.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-center gap-1 px-2 hover:bg-bg-overlay"
                  >
                    <SaveButton
                      saved={s.saved}
                      label={s.query}
                      onClick={() => onToggleSaved(s)}
                    />
                    <button
                      type="button"
                      onClick={() => onPick(s.query)}
                      className="min-w-0 flex-1 truncate py-1.5 text-left text-sm text-fg-muted hover:text-fg"
                    >
                      {s.query}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(s)}
                      aria-label={`Remove “${s.query}”`}
                      className="rounded px-1.5 py-0.5 font-mono text-2xs text-fg-faint hover:text-red-400"
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ),
      )}
    </div>
  );
}

export function SaveButton({
  saved,
  label,
  showText = false,
  onClick,
}: {
  saved: boolean;
  label: string;
  showText?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={saved}
      aria-label={`Save “${label}”`}
      title={saved ? "Remove from saved" : "Save this search"}
      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-2xs transition-colors ${
        saved ? "text-accent-bright" : "text-fg-subtle hover:text-fg"
      }`}
    >
      {saved ? "★" : "☆"}
      {showText && (saved ? " Saved" : " Save")}
    </button>
  );
}
