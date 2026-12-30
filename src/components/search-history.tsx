import type { SearchHistoryItem } from "@/types";
import { CloseIcon, StarIcon } from "@/components/icons";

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
      className="absolute inset-x-0 top-full z-30 mt-2 max-h-96 animate-rise overflow-y-auto rounded-xl border border-border bg-bg-raised py-2 text-fg shadow-xl"
    >
      {groups.map(
        ({ label, items }) =>
          items.length > 0 && (
            <section key={label} aria-label={`${label} searches`}>
              <div className="flex items-center justify-between px-4 py-1.5 text-sm text-fg-muted">
                <h3 className="font-bold">{label}</h3>
                {label === "Recent" && (
                  <button
                    type="button"
                    onClick={onClearRecent}
                    className="rounded px-1 hover:text-fg hover:underline"
                  >
                    Clear recent
                  </button>
                )}
              </div>
              <ul>
                {items.map((s) => (
                  <li key={s.id} className="flex items-center gap-1 px-2 hover:bg-bg-subtle">
                    <SaveButton
                      saved={s.saved}
                      label={s.query}
                      onClick={() => onToggleSaved(s)}
                    />
                    <button
                      type="button"
                      onClick={() => onPick(s.query)}
                      className="min-w-0 flex-1 truncate py-2.5 text-left"
                    >
                      {s.query}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(s)}
                      aria-label={`Remove “${s.query}”`}
                      className="rounded-md p-2 text-fg-subtle hover:text-danger"
                    >
                      <CloseIcon />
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
      title={saved ? "Remove from saved" : "Save this question"}
      className={`flex shrink-0 items-center gap-1.5 rounded-md p-2 font-medium transition-colors hover:bg-bg ${
        saved ? "text-accent" : "text-fg-muted hover:text-fg"
      }`}
    >
      <StarIcon filled={saved} />
      {showText && (saved ? "Saved" : "Save")}
    </button>
  );
}
