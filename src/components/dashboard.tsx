"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AccountSummary } from "@/app/api/accounts/route";
import { AccountsPanel } from "@/components/accounts-panel";
import { SearchBar } from "@/components/search-bar";
import { EmailList } from "@/components/email-list";
import type { ConnectNotice } from "@/lib/connect-status";

const NOTICE_COLOR: Record<ConnectNotice["tone"], string> = {
  success: "text-emerald-400",
  info: "text-fg-muted",
  error: "text-red-400",
};

export function Dashboard({
  initialAccounts,
  initialNotice,
}: {
  initialAccounts: AccountSummary[];
  initialNotice: ConnectNotice | null;
}) {
  const [accounts, setAccounts] = useState(initialAccounts);
  const [notice, setNotice] = useState(initialNotice);

  // Drop ?connect= from the address so a reload doesn't repeat the notice.
  useEffect(() => {
    if (initialNotice) window.history.replaceState(null, "", "/dashboard");
  }, [initialNotice]);

  const latestRefresh = useRef(0);
  const refreshAccounts = useCallback(async () => {
    const request = ++latestRefresh.current;
    try {
      const res = await fetch("/api/accounts");
      if (!res.ok) return;
      const data = (await res.json()) as { accounts: AccountSummary[] };
      // Ignore a slow reply that started before a newer change.
      if (request === latestRefresh.current) setAccounts(data.accounts);
    } catch {
      // Offline or restarting: keep what we have until the next refresh.
    }
  }, []);

  // Poll while any account is mid-sync so the UI reflects progress.
  const anySyncing = accounts.some(
    (a) => a.syncStatus === "SYNCING" || a.syncStatus === "IDLE",
  );
  useEffect(() => {
    if (!anySyncing) return;
    const t = setInterval(refreshAccounts, 3000);
    return () => clearInterval(t);
  }, [anySyncing, refreshAccounts]);

  return (
    <>
      {accounts.length > 0 && (
        <div className="border-b border-border bg-bg-subtle px-4 py-2.5">
          <AccountsPanel
            accounts={accounts}
            setAccounts={setAccounts}
            refresh={refreshAccounts}
            onError={(message) => setNotice({ tone: "error", message })}
          />
        </div>
      )}

      {notice && (
        <div
          role={notice.tone === "error" ? "alert" : "status"}
          className="flex items-center justify-between gap-3 border-b border-border bg-bg-raised px-4 py-2"
        >
          <span className={`text-sm ${NOTICE_COLOR[notice.tone]}`}>
            {notice.message}
          </span>
          <button
            onClick={() => setNotice(null)}
            aria-label="Dismiss message"
            className="rounded px-1.5 py-0.5 font-mono text-2xs text-fg-subtle transition-colors hover:bg-bg-overlay hover:text-fg"
          >
            ✕
          </button>
        </div>
      )}

      <SearchBar />

      <main className="flex-1">
        <EmailList
          accounts={accounts}
          revision={accounts.map((a) => `${a.id}:${a.emailCount}`).join()}
        />
      </main>
    </>
  );
}
