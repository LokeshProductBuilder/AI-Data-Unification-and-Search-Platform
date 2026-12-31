"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { SearchCitation, SearchHistoryItem } from "@/types";
import { EmailDetail } from "@/components/email-detail";
import { ProviderBadge } from "@/components/provider-badge";
import { formatEmailDate, formatEventDate, displaySender } from "@/lib/format";
import { SaveButton, SearchHistory } from "@/components/search-history";
import { SearchIcon } from "@/components/icons";
import { parseAnswer, parseAnswerCitations, type AnswerSpan } from "@/lib/citations";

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

const MAIL_SUGGESTIONS = [
  "What bills do I have coming up?",
  "Do I have any trips booked?",
  "What have I ordered recently?",
];

/** The props say what there is to ask about, which picks the example questions. */
export function SearchBar({
  mail,
  files,
  calendar,
}: {
  mail: boolean;
  files: boolean;
  calendar: boolean;
}) {
  const suggestions = [
    ...(files ? ["What are the main points in my files?"] : []),
    ...(calendar ? ["What's on my calendar this week?"] : []),
    ...(mail ? MAIL_SUGGESTIONS : []),
  ].slice(0, 4);
  const [query, setQuery] = useState("");
  const [answer, setAnswer] = useState("");
  const [sources, setSources] = useState<SearchCitation[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [asked, setAsked] = useState("");
  const [searches, setSearches] = useState<SearchHistoryItem[]>([]);
  const [focused, setFocused] = useState(false);
  const [openEmailId, setOpenEmailId] = useState<string | null>(null);
  const closeEmail = useCallback(() => setOpenEmailId(null), []);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const request = useRef<AbortController | null>(null);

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
    setShowAll(false);
    setOpen(true);
    setQuery(text);
    setAsked(q);

    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: q,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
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
    setShowAll(false);
    setError(null);
    setQuery("");
    inputRef.current?.focus();
  };

  const isSaved = searches.some((s) => s.saved && s.query === asked);
  const segments = parseAnswerCitations(answer);
  const cited = new Set(segments.map((seg) => (seg.type === "citation" ? seg.index : 0)));
  // Lead with the emails the answer used. The rest stay one click away.
  const shownSources = sources
    .map((source, i) => ({ source, number: i + 1 }))
    .filter(({ number }) => showAll || cited.has(number));

  const renderSpan = (span: AnswerSpan, key: number) => {
    const source = span.type === "citation" ? sources[span.index - 1] : undefined;
    if (span.type === "text" || !source) {
      const text = span.type === "text" ? span.value : `[${span.index}]`;
      return span.bold ? <strong key={key}>{text}</strong> : <span key={key}>{text}</span>;
    }
    return (
      <button
        key={key}
        type="button"
        onClick={() => setOpenEmailId(source.id)}
        className="mx-0.5 inline-block min-w-6 rounded bg-marker px-1.5 text-center text-base font-bold leading-6 hover:bg-marker-hover"
        aria-label={`Open source ${span.index}`}
      >
        {span.index}
      </button>
    );
  };

  return (
    <>
      <div className="on-blue bg-accent text-white">
        <div className={`shell ${open ? "pb-6 pt-2" : "pb-10 pt-6 sm:pb-14 sm:pt-10"}`}>
          {!open && (
            <h1 className="mb-5 text-4xl font-bold leading-none tracking-tighter sm:mb-7 sm:text-6xl">
              Ask your inbox anything.
            </h1>
          )}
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
            className="relative"
          >
            <div className="flex items-center gap-2 rounded-xl bg-bg-raised p-2 pl-4 text-fg focus-within:ring-4 focus-within:ring-marker">
              <span className="hidden text-fg-subtle sm:block">
                <SearchIcon />
              </span>
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ask a question"
                className="min-w-0 flex-1 bg-transparent py-2 text-lg placeholder:text-fg-subtle focus:outline-none sm:px-2"
                aria-label="Ask a question"
                maxLength={500}
                autoComplete="off"
              />
              {open && (
                <button
                  type="button"
                  onClick={reset}
                  className="shrink-0 rounded-md px-2 py-2 text-fg-muted hover:text-fg"
                >
                  Clear
                </button>
              )}
              <button
                type="submit"
                disabled={streaming || query.trim().length === 0}
                className="btn btn-primary shrink-0 px-5"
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

          {suggestions.length > 0 && !open && (
            <ul aria-label="Example questions" className="mt-4 flex flex-wrap gap-2">
              {suggestions.map((question) => (
                <li key={question}>
                  <button
                    type="button"
                    onClick={() => ask(question)}
                    className="rounded-lg bg-accent-hover px-3.5 py-2 text-left hover:bg-fg"
                  >
                    {question}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {open && (
        <div className="shell pt-6 sm:pt-8">
          <section aria-label="Answer" className="animate-rise rounded-2xl bg-bg-raised">
            <div className="p-5 sm:p-8">
              <div className="flex items-start justify-between gap-4">
                <h2 className="pt-1.5 font-medium text-fg-muted">{asked}</h2>
                <SaveButton
                  showText
                  saved={isSaved}
                  label={asked}
                  onClick={() => setSaved(asked, !isSaved)}
                />
              </div>
              {error ? (
                <p role="alert" className="mt-2 text-lg text-danger">{error}</p>
              ) : streaming && answer === "" ? (
                <p role="status" className="mt-2 text-lg text-fg-muted">
                  Looking for the answer…
                </p>
              ) : (
                <div
                  data-testid="answer"
                  className="mt-2 max-w-3xl space-y-4 text-pretty text-lg leading-relaxed sm:text-xl sm:leading-relaxed"
                >
                  {parseAnswer(answer).map((block, i) => {
                    if (block.type === "paragraph") {
                      return (
                        <p key={i} className="whitespace-pre-wrap">
                          {block.spans.map(renderSpan)}
                        </p>
                      );
                    }
                    const items = block.items.map((spans, j) => (
                      <li key={j} className="pl-1">
                        {spans.map(renderSpan)}
                      </li>
                    ));
                    return block.start === null ? (
                      <ul key={i} className="list-disc space-y-2 pl-6">
                        {items}
                      </ul>
                    ) : (
                      <ol key={i} start={block.start} className="list-decimal space-y-2 pl-7">
                        {items}
                      </ol>
                    );
                  })}
                </div>
              )}
            </div>

            {!streaming && sources.length > 0 && (
              <div className="border-t border-border-subtle p-3 sm:px-6 sm:py-5">
                {shownSources.length > 0 && (
                  <>
                    <h3 className="px-2 font-bold">
                      {showAll ? "Sources that were checked" : "Where this came from"}
                    </h3>
                    <ol className="mt-1">
                      {shownSources.map(({ source: s, number }) => (
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => setOpenEmailId(s.id)}
                            className="flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-bg-subtle"
                          >
                            <span
                              className={`w-7 shrink-0 rounded text-center font-bold leading-6 ${
                                cited.has(number) ? "bg-marker" : "text-fg-subtle"
                              }`}
                            >
                              {number}
                            </span>
                            <span className="min-w-0 flex-1 sm:flex sm:gap-4">
                              <span className="block truncate sm:w-40 sm:shrink-0">
                                {displaySender(s.fromName, s.fromEmail)}
                              </span>
                              <span className="block min-w-0 truncate font-medium">
                                {s.subject || "(no subject)"}
                              </span>
                            </span>
                            <ProviderBadge provider={s.provider} />
                            <span className="hidden w-20 shrink-0 text-right text-sm tabular-nums text-fg-muted sm:block">
                              {s.provider === "CALENDAR" ? formatEventDate(s.receivedAt) : formatEmailDate(s.receivedAt)}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  </>
                )}
                {(showAll || shownSources.length < sources.length) && (
                  <button
                    type="button"
                    onClick={() => setShowAll(!showAll)}
                    className="mt-1 rounded px-2 py-1 font-medium text-accent hover:underline"
                  >
                    {showAll
                      ? "Show fewer"
                      : `Show all ${sources.length} sources that were checked`}
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {openEmailId && <EmailDetail key={openEmailId} emailId={openEmailId} onClose={closeEmail} />}
    </>
  );
}
