"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import type { AccountSummary } from "@/app/api/accounts/route";
import { ProviderBadge } from "@/components/provider-badge";
import { formatFullDate } from "@/lib/format";

const STATUS_LABEL: Record<AccountSummary["syncStatus"], string> = {
  IDLE: "Queued",
  SYNCING: "Syncing…",
  COMPLETED: "Synced",
  FAILED: "Failed",
};

const STATUS_COLOR: Record<AccountSummary["syncStatus"], string> = {
  IDLE: "text-fg-subtle",
  SYNCING: "text-accent-bright",
  COMPLETED: "text-emerald-400",
  FAILED: "text-red-400",
};

export function AccountsPanel({
  accounts,
  setAccounts,
  refresh,
  onError,
}: {
  accounts: AccountSummary[];
  setAccounts: Dispatch<SetStateAction<AccountSummary[]>>;
  refresh: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const [resyncing, setResyncing] = useState(false);
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null);

  const disconnect = async (account: AccountSummary) => {
    const detail =
      account.emailCount > 0
        ? ` This permanently deletes ${account.emailCount} stored email${
            account.emailCount === 1 ? "" : "s"
          }.`
        : "";
    const ok = window.confirm(
      `Disconnect ${account.accountEmail}?${detail} This cannot be undone.`,
    );
    if (!ok) return;

    setDisconnectingId(account.id);
    try {
      const res = await fetch(`/api/accounts/${account.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Disconnect failed");
      // Only drop it once the server has: this also reloads the inbox.
      setAccounts((prev) => prev.filter((a) => a.id !== account.id));
    } catch {
      onError(`Couldn't disconnect ${account.accountEmail}. Please try again.`);
    } finally {
      await refresh();
      setDisconnectingId(null);
    }
  };

  const resync = async () => {
    setResyncing(true);
    try {
      const res = await fetch("/api/sync", { method: "POST" });
      if (!res.ok) throw new Error("Sync request failed");
    } catch {
      onError("Couldn't start the sync. Please try again.");
    } finally {
      await refresh();
      setResyncing(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {accounts.map((a) => (
        <div
          key={a.id}
          className="flex items-center gap-2 rounded-md border border-border bg-bg-raised px-2.5 py-1.5"
        >
          <ProviderBadge provider={a.provider} />
          <span className="max-w-[180px] truncate text-2xs text-fg-muted">
            {a.accountEmail}
          </span>
          <span
            className={`font-mono text-2xs ${STATUS_COLOR[a.syncStatus]}`}
            title={
              a.syncError ??
              (a.lastSyncedAt
                ? `Last synced ${formatFullDate(a.lastSyncedAt)}`
                : undefined)
            }
          >
            {a.syncStatus === "SYNCING" && (
              <span className="mr-1 inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
            )}
            {STATUS_LABEL[a.syncStatus]}
            {a.syncStatus === "COMPLETED" && a.emailCount > 0 && (
              <span className="text-fg-faint"> · {a.emailCount}</span>
            )}
          </span>
          <button
            onClick={() => disconnect(a)}
            disabled={disconnectingId === a.id}
            title={`Disconnect ${a.accountEmail} and delete its emails`}
            aria-label={`Disconnect ${a.accountEmail}`}
            className="ml-0.5 rounded p-0.5 font-mono text-2xs text-fg-faint transition-colors hover:bg-bg-overlay hover:text-red-400 disabled:opacity-50"
          >
            {disconnectingId === a.id ? "…" : "✕"}
          </button>
        </div>
      ))}

      <div className="ml-auto flex items-center gap-2">
        {accounts.length > 0 && (
          <button
            onClick={resync}
            disabled={resyncing}
            className="rounded-md border border-border bg-bg-raised px-2.5 py-1.5 font-mono text-2xs text-fg-muted transition-colors hover:border-border-strong hover:text-fg disabled:opacity-50"
          >
            {resyncing ? "Queuing…" : "Re-sync"}
          </button>
        )}
        <a
          href="/api/connect/gmail"
          className="rounded-md border border-border bg-bg-raised px-2.5 py-1.5 font-mono text-2xs text-fg transition-colors hover:border-provider-gmail/50"
        >
          + Gmail
        </a>
        <a
          href="/api/connect/outlook"
          className="rounded-md border border-border bg-bg-raised px-2.5 py-1.5 font-mono text-2xs text-fg transition-colors hover:border-provider-outlook/50"
        >
          + Outlook
        </a>
      </div>
    </div>
  );
}
