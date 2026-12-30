"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SearchCitation, SearchHistoryItem } from "@/types";
import { EmailDetail } from "@/components/email-detail";
import { ProviderBadge } from "@/components/provider-badge";
import { formatEmailDate, displaySender } from "@/lib/format";
import { SaveButton, SearchHistory } from "@/components/search-history";
import { parseAnswerCitations } from "@/lib/citations";

type StreamEvent =
  | { type: "sources"; sources: SearchCitation[] }
  | { type: "delta"; text: string }
  | { type: "done" }
  | { type: "error"; message: string };

const GENERIC_ERROR = "Something went wrong. Please try again.";

/** History is a convenience, so a failure returns null and search carries on. */
async function fetchSearches(): Promise<SearchHistoryItem[] | null> {
  try {
    const res = await fetch("/api/searches");
    if (!res.ok) return null;
    const data = (await res.json()) as { searches: SearchHistoryItem[] };
    return data.searches;
  } catch {
    return null;
  }
}

export function SearchBar() {
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState<SearchCitation[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [activeSource, setActiveSource] = useState<number | null>(null);
  const [asked, setAsked] = useState("");
  const [searches, setSearches] = useState<SearchHistoryItem[]>([]);
  const [focused, setFocused] = useState(false);
  const [openEmailId, setOpenEmailId] = useState<string | null>(null);
  const closeEmail = useCallback(() => setOpenEmailId(null), []);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const request = useRef<AbortController | null>(null);
  const sourceRefs = useRef<(HTMLLIElement | null)[]>([]);

  const loadSearches = async () => {
    const latest = await fetchSearches();
    if (latest) setSearches(latest);
  };

  useEffect(() => {
    void fetchSearches().then((latest) => {
      if (latest) setSearches(latest);
    });
  }, []);

  // Reloading afterwards shows the true state whether or not the change worked.
  const changeSearches = async (url: string, init: RequestInit) => {
    await fetch(url, init).catch(() => null);
    await loadSearches();
  };
  const setSaved = (q: string, saved: boolean) =>
    changeSearches("/api/searches", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: q, saved }),
    });

  // Scroll to and briefly highlight the source behind a clicked [n] citation.
  const jumpToSource = (index: number) => {
    const el = sourceRefs.current[index - 1];
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    setActiveSource(index);
  };

  // Keyboard shortcuts: "/" or ⌘K / Ctrl+K focuses search.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable;

      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const ask = async (text: string) => {
    const q = text.trim();
    if (!q || streaming) return;

    const controller = new AbortController();
    request.current = controller;
    setStreaming(true);
    setError(null);
    setAnswer("");
    setSources([]);
    setActiveSource(null);
    setOpen(true);
    setQuery(text);
    setAsked(q);

    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(data?.error ?? GENERIC_ERROR);
        return;
      }
      void loadSearches();

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      // Parse newline-delimited JSON events as they arrive.
      while (true) {
        const { value, done } = await reader.read();
        if (done || controller.signal.aborted) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as StreamEvent;
          if (event.type === "sources") setSources(event.sources);
          else if (event.type === "delta") setAnswer((a) => a + event.text);
          else if (event.type === "error") setError(event.message);
        }
      }
    } catch {
      if (!controller.signal.aborted) {
        setError(GENERIC_ERROR);
      }
    } finally {
      if (request.current === controller) setStreaming(false);
    }
  };

  const reset = () => {
    request.current?.abort();
    request.current = null;
    setStreaming(false);
    setOpen(false);
    setAnswer("");
    setSources([]);
    setActiveSource(null);
    setError(null);
    setQuery("");
    inputRef.current?.focus();
  };

  const isSaved = searches.some((s) => s.saved && s.query === asked);

  return (
    <div className="border-b border-border bg-bg-subtle">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(query);
        }}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") (document.activeElement as HTMLElement).blur();
        }}
        className="relative px-4 py-3"
      >
        <div className="group flex items-center gap-3 rounded-lg border border-border bg-bg-raised px-3.5 py-2.5 transition-colors focus-within:border-accent/60 focus-within:shadow-glow">
          <SearchGlyph streaming={streaming} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask anything about your email: “what did Stripe say about the failed payment?”"
            className="min-w-0 flex-1 bg-transparent text-sm text-fg placeholder:text-fg-faint focus:outline-none"
            aria-label="Ask about your email"
            maxLength={500}
            autoComplete="off"
          />
          {!open && query.length === 0 && (
            <kbd className="pointer-events-none hidden shrink-0 items-center gap-0.5 rounded border border-border bg-bg-overlay px-1.5 py-0.5 font-mono text-2xs text-fg-subtle sm:inline-flex">
              ⌘K
            </kbd>
          )}
          {open && (
            <button
              type="button"
              onClick={reset}
              className="shrink-0 rounded px-1.5 py-0.5 font-mono text-2xs text-fg-subtle hover:text-fg"
            >
              clear
            </button>
          )}
          <button
            type="submit"
            disabled={streaming || query.trim().length === 0}
            className="shrink-0 rounded-md bg-accent px-3 py-1.5 font-mono text-2xs font-medium text-white transition-colors hover:bg-accent-hover disabled:opacity-40"
          >
            {streaming ? "Searching…" : "Ask"}
          </button>
        </div>
        {focused && !open && query === "" && searches.length > 0 && (
          <SearchHistory
            searches={searches}
            onPick={ask}
            onToggleSaved={(s) => setSaved(s.query, !s.saved)}
            onRemove={(s) =>
              changeSearches(`/api/searches/${s.id}`, { method: "DELETE" })
            }
            onClearRecent={() =>
              changeSearches("/api/searches", { method: "DELETE" })
            }
          />
        )}
      </form>

      {open && (
        <div className="animate-fade-in px-4 pb-4">
          <div className="rounded-lg border border-border bg-bg-raised">
            <div className="border-b border-border-subtle px-4 py-3">
              <div className="mb-1 flex items-center justify-between">
                <span className="font-mono text-2xs uppercase tracking-widest text-accent-bright">
                  Answer
                </span>
                <SaveButton
                  showText
                  saved={isSaved}
                  label={asked}
                  onClick={() => setSaved(asked, !isSaved)}
                />
              </div>
              {error ? (
                <p className="text-sm text-red-400">{error}</p>
              ) : (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg">
                  {parseAnswerCitations(answer).map((seg, i) => {
                    if (seg.type === "text") {
                      return <span key={i}>{seg.value}</span>;
                    }
                    const hasSource =
                      seg.index >= 1 && seg.index <= sources.length;
                    if (!hasSource) {
                      return <span key={i}>{`[${seg.index}]`}</span>;
                    }
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => jumpToSource(seg.index)}
                        className="mx-0.5 inline-flex -translate-y-px items-center rounded bg-accent/15 px-1 align-baseline font-mono text-2xs font-medium text-accent-bright transition-colors hover:bg-accent/30"
                        aria-label={`Jump to source ${seg.index}`}
                      >
                        {seg.index}
                      </button>
                    );
                  })}
                  {streaming && (
                    <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-accent align-middle" />
                  )}
                </p>
              )}
            </div>

            {sources.length > 0 && (
              <div className="px-4 py-3">
                <div className="mb-2 font-mono text-2xs uppercase tracking-widest text-fg-subtle">
                  {sources.length} sources
                </div>
                <ol className="space-y-1">
                  {sources.map((s, i) => (
                    <li
                      key={s.id}
                      ref={(el) => {
                        sourceRefs.current[i] = el;
                      }}
                      className={`rounded text-2xs transition-colors ${
                        activeSource === i + 1
                          ? "bg-accent/10 ring-1 ring-accent/40"
                          : ""
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenEmailId(s.id)}
                        className="flex w-full items-center gap-2 rounded px-1 py-0.5 text-left hover:bg-bg-overlay"
                      >
                        <span className="w-5 shrink-0 text-right font-mono text-fg-faint">
                          {i + 1}
                        </span>
                        <ProviderBadge provider={s.provider} className="shrink-0" />
                        <span className="w-20 shrink-0 truncate text-fg-muted sm:w-40">
                          {displaySender(s.fromName, s.fromEmail)}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-fg">
                          {s.subject || "(no subject)"}
                        </span>
                        <span className="shrink-0 font-mono tabular-nums text-fg-subtle">
                          {formatEmailDate(s.receivedAt)}
                        </span>
                        <span className="w-12 shrink-0 text-right font-mono tabular-nums text-fg-faint">
                          {(s.similarity * 100).toFixed(0)}%
                        </span>
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </div>
      )}

      {openEmailId && <EmailDetail key={openEmailId} emailId={openEmailId} onClose={closeEmail} />}
    </div>
  );
}

function SearchGlyph({ streaming }: { streaming: boolean }) {
  return (
    <svg
      className={`h-4 w-4 shrink-0 ${streaming ? "animate-pulse text-accent" : "text-fg-subtle"}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}
