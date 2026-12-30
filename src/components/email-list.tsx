"use client";

import { useEffect, useRef, useState } from "react";
import type { Provider } from "@prisma/client";
import type { AccountSummary } from "@/app/api/accounts/route";
import type { EmailListItem } from "@/types";
import { ProviderBadge } from "@/components/provider-badge";
import { EmailDetail } from "@/components/email-detail";
import { InboxSkeleton } from "@/components/skeleton";
import { emptyInbox, type EmptyInbox } from "@/lib/empty-inbox";
import { formatEmailDate, formatFullDate, displaySender } from "@/lib/format";

type Filter = "ALL" | Provider;

const FILTERS: { key: Filter; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "GMAIL", label: "Gmail" },
  { key: "OUTLOOK", label: "Outlook" },
];

type LoadMode = "reset" | "refresh" | "more";

/** `revision` changes whenever stored mail does, which refreshes the list. */
export function EmailList({
  accounts,
  revision,
}: {
  accounts: AccountSummary[];
  revision: string;
}) {
  const [emails, setEmails] = useState<EmailListItem[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState<LoadMode | null>("reset");
  const [failed, setFailed] = useState<LoadMode | null>(null);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement | null>(null);
  const loadedFilter = useRef<Filter | null>(null);
  const latestRequest = useRef(0);

  const load = async (mode: LoadMode) => {
    const request = ++latestRequest.current;
    setLoading(mode);
    setFailed(null);
    if (mode === "reset") {
      setEmails([]);
      setTotal(null);
      setCursor(null);
    }

    const params = new URLSearchParams();
    if (filter !== "ALL") params.set("provider", filter);
    if (mode === "more" && cursor) params.set("cursor", cursor);
    // Refresh everything already on screen, so the scroll position holds.
    if (mode === "refresh") {
      params.set("limit", String(Math.max(50, emails.length)));
    }

    try {
      const res = await fetch(`/api/emails?${params.toString()}`);
      if (!res.ok) throw new Error("Loading emails failed");
      const data = (await res.json()) as {
        emails: EmailListItem[];
        total: number;
        nextCursor: string | null;
      };
      // A newer request, such as another filter, has replaced this one.
      if (request !== latestRequest.current) return;
      setEmails((prev) =>
        mode === "more" ? [...prev, ...data.emails] : data.emails,
      );
      setTotal(data.total);
      setCursor(data.nextCursor);
    } catch {
      if (request === latestRequest.current) setFailed(mode);
    } finally {
      if (request === latestRequest.current) setLoading(null);
    }
  };

  useEffect(() => {
    const mode = loadedFilter.current === filter ? "refresh" : "reset";
    loadedFilter.current = filter;
    void load(mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, revision]);

  // Infinite scroll.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !cursor || loading || failed) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) void load("more");
      },
      { rootMargin: "400px" },
    );
    io.observe(el);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor, loading, failed]);

  return (
    <section className="flex flex-col">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-bg/80 px-4 py-2.5 backdrop-blur">
        <div className="flex items-center gap-2">
          <h2 className="font-mono text-2xs uppercase tracking-widest text-fg-subtle">
            Inbox
          </h2>
          <span className="font-mono text-2xs text-fg-faint">
            {total !== null &&
              `${total.toLocaleString()} message${total === 1 ? "" : "s"}`}
          </span>
        </div>
        <div className="flex items-center gap-1 rounded-md border border-border bg-bg-raised p-0.5">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`rounded px-2 py-1 font-mono text-2xs transition-colors ${
                filter === f.key
                  ? "bg-accent/15 text-accent-bright"
                  : "text-fg-muted hover:text-fg"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </header>

      <ul className="divide-y divide-border-subtle">
        {emails.map((email) => (
          <li key={email.id}>
            <button
              type="button"
              onClick={() => setSelectedId(email.id)}
              className={`group flex w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-bg-subtle ${
                selectedId === email.id ? "bg-bg-subtle" : ""
              }`}
            >
              <ProviderBadge provider={email.provider} className="shrink-0" />
              <span
                className={`w-24 shrink-0 truncate text-sm sm:w-44 ${
                  email.isRead ? "text-fg-muted" : "font-semibold text-fg"
                }`}
              >
                {displaySender(email.fromName, email.fromEmail)}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm">
                <span className={email.isRead ? "text-fg" : "font-semibold text-fg"}>
                  {email.subject || "(no subject)"}
                </span>
                <span className="ml-2 text-fg-subtle">{email.snippet}</span>
              </span>
              <time
                dateTime={email.receivedAt}
                title={formatFullDate(email.receivedAt)}
                className="shrink-0 font-mono text-2xs tabular-nums text-fg-subtle"
              >
                {formatEmailDate(email.receivedAt)}
              </time>
            </button>
          </li>
        ))}
      </ul>

      {emails.length === 0 && (!loading || loading === "refresh") && !failed && (
        <EmptyState {...emptyInbox(accounts, filter)} />
      )}

      {failed && (
        <div role="alert" className="px-4 py-6 text-center text-sm text-red-400">
          Couldn&apos;t load your emails.{" "}
          <button
            onClick={() => load(failed)}
            className="text-accent-bright hover:underline"
          >
            Try again
          </button>
        </div>
      )}

      <div ref={sentinel} />
      {loading === "reset" && <InboxSkeleton rows={12} />}
      {loading === "more" && <InboxSkeleton rows={3} />}

      {selectedId && (
        <EmailDetail key={selectedId} emailId={selectedId} onClose={() => setSelectedId(null)} />
      )}
    </section>
  );
}

const CONNECT = {
  GMAIL: { href: "/api/connect/gmail", label: "Connect Gmail" },
  OUTLOOK: { href: "/api/connect/outlook", label: "Connect Outlook" },
} as const;

function EmptyState({ title, detail, connect, syncing }: EmptyInbox) {
  return (
    <div className="flex flex-col items-center px-4 py-16 text-center">
      {syncing && (
        <span className="mb-3 h-2 w-2 animate-pulse rounded-full bg-accent" />
      )}
      <h3 className="text-sm font-medium text-fg">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-fg-subtle">{detail}</p>
      {connect.length > 0 && (
        <div className="mt-4 flex gap-2">
          {connect.map((provider) => (
            <a
              key={provider}
              href={CONNECT[provider].href}
              className="rounded-md border border-border bg-bg-raised px-3 py-1.5 font-mono text-2xs text-fg transition-colors hover:border-accent/60"
            >
              {CONNECT[provider].label}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
