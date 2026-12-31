"use client";

import { useEffect, useRef, useState } from "react";
import type { AccountSummary } from "@/app/api/accounts/route";
import type { EmailListItem } from "@/types";
import { ProviderBadge } from "@/components/provider-badge";
import { EmailDetail } from "@/components/email-detail";
import { InboxSkeleton } from "@/components/skeleton";
import { emptyInbox, type EmptyInbox } from "@/lib/empty-inbox";
import { sourceTabs, splitEvents, type SourceFilter } from "@/lib/source-tabs";
import { formatEmailDate, formatEventDay, formatFullDate, displaySender } from "@/lib/format";

const TITLE: Record<SourceFilter, { title: string; unit: string }> = {
  ALL: { title: "Inbox", unit: "email" },
  GMAIL: { title: "Inbox", unit: "email" },
  OUTLOOK: { title: "Inbox", unit: "email" },
  CALENDAR: { title: "Calendar", unit: "event" },
  DRIVE: { title: "Drive files", unit: "file" },
  UPLOAD: { title: "Uploaded files", unit: "file" },
};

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
  const [chosen, setChosen] = useState<SourceFilter | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const sentinel = useRef<HTMLDivElement | null>(null);
  const loadedFilter = useRef<SourceFilter | null>(null);
  const latestRequest = useRef(0);

  // A source can be disconnected while its tab is open.
  const tabs = sourceTabs(accounts);
  const filter = tabs.find((tab) => tab.key === chosen)?.key ?? tabs[0]?.key ?? "ALL";
  const { title, unit } = TITLE[filter];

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

  const { upcoming, past } = splitEvents(filter === "CALENDAR" ? emails : []);

  return (
    <section aria-label={title} className="min-w-0 rounded-2xl bg-bg-raised">
      <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-t-2xl border-b border-border-subtle bg-bg-raised px-4 py-3 sm:px-5">
        <h2 className="text-lg font-bold tracking-tight">
          {title}{" "}
          <span className="ml-1 text-base font-normal tracking-normal text-fg-muted">
            {total !== null &&
              `${total.toLocaleString()} ${unit}${total === 1 ? "" : "s"}`}
          </span>
        </h2>
        <div role="group" aria-label="Show items from" className="flex max-w-full overflow-x-auto rounded-lg bg-bg p-1">
          {tabs.map((f) => (
            <button
              key={f.key}
              onClick={() => setChosen(f.key)}
              aria-pressed={filter === f.key}
              className={`shrink-0 rounded-md px-3 py-1 text-sm font-medium transition-colors ${
                filter === f.key ? "bg-accent text-white" : "text-fg-muted hover:text-fg"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </header>

      {filter === "CALENDAR" ? (
        [
          { label: "Coming up", events: upcoming },
          { label: "Past", events: past },
        ].map(
          ({ label, events }) =>
            events.length > 0 && (
              <div key={label}>
                <h3 className="px-4 pb-1 pt-4 text-sm font-bold text-fg-muted sm:px-5">{label}</h3>
                <ul className="divide-y divide-border-subtle">
                  {events.map((event) => (
                    <ItemRow key={event.id} item={event} onOpen={setSelectedId} />
                  ))}
                </ul>
              </div>
            ),
        )
      ) : (
        <ul className="divide-y divide-border-subtle">
          {emails.map((email) => (
            <ItemRow key={email.id} item={email} onOpen={setSelectedId} />
          ))}
        </ul>
      )}

      {emails.length === 0 && (!loading || loading === "refresh") && !failed && (
        <EmptyState {...emptyInbox(accounts, filter)} />
      )}

      {failed && (
        <div role="alert" className="px-4 py-10 text-center text-danger">
          Couldn&apos;t load your {unit}s.{" "}
          <button
            onClick={() => load(failed)}
            className="font-medium text-accent underline"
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

/** The start time, taken from the event's own text so the two can't disagree. */
const eventTime = (event: EmailListItem) =>
  event.snippet?.endsWith("(all day)")
    ? "All day"
    : (/, (\d{1,2}:\d{2}\s?[AP]M) to /.exec(event.snippet ?? "")?.[1] ?? "");

function ItemRow({ item: email, onOpen }: { item: EmailListItem; onOpen: (id: string) => void }) {
  const isEvent = email.provider === "CALENDAR";
  return (
      <li>
        <button
          type="button"
          onClick={() => onOpen(email.id)}
          className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-left transition-colors hover:bg-bg-subtle sm:grid-cols-[10rem_minmax(0,1fr)_auto_4.75rem] sm:px-5"
        >
          <span className={`order-1 truncate ${email.isRead ? "" : "font-bold"}`}>
            {!email.isRead && (
              <span className="mr-2 inline-block h-2 w-2 -translate-y-px rounded-full bg-accent">
                <span className="sr-only">Unread</span>
              </span>
            )}
            {isEvent ? formatEventDay(email.receivedAt) : displaySender(email.fromName, email.fromEmail)}
          </span>
          <span className="order-3 truncate sm:order-2">
            <span className={email.isRead ? "" : "font-bold"}>
              {email.subject || "(no subject)"}
            </span>
            <span className="ml-2 text-fg-subtle">{email.snippet}</span>
          </span>
          <ProviderBadge provider={email.provider} className="order-4 justify-self-end sm:order-3" />
          <time
            dateTime={email.receivedAt}
            title={isEvent ? undefined : formatFullDate(email.receivedAt)}
            className="order-2 text-right text-sm tabular-nums text-fg-muted sm:order-4"
          >
            {isEvent ? eventTime(email) : formatEmailDate(email.receivedAt)}
          </time>
        </button>
      </li>
  );
}

const CONNECT = {
  GMAIL: { href: "/api/connect/gmail", label: "Connect Gmail" },
  OUTLOOK: { href: "/api/connect/outlook", label: "Connect Outlook" },
} as const;

function EmptyState({ title, detail, connect, syncing }: EmptyInbox) {
  return (
    <div className="flex flex-col items-center px-4 py-16 text-center">
      {syncing && <span className="mb-4 h-3 w-3 animate-pulse rounded-full bg-accent" />}
      <h3 className="text-xl font-bold tracking-tight">{title}</h3>
      <p className="mt-2 max-w-md text-fg-muted">{detail}</p>
      {connect && (
        <a href={CONNECT[connect].href} className="btn btn-primary mt-5">
          {CONNECT[connect].label}
        </a>
      )}
    </div>
  );
}
