"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AccountSummary } from "@/app/api/accounts/route";
import { AccountsPanel } from "@/components/accounts-panel";
import { ConnectFirst } from "@/components/connect-first";
import { CloseIcon } from "@/components/icons";
import { SearchBar } from "@/components/search-bar";
import { EmailList } from "@/components/email-list";
import type { ConnectNotice } from "@/lib/connect-status";

const NOTICE_COLOR: Record<ConnectNotice["tone"], string> = {
  success: "bg-[#d9f2e3]",
  info: "bg-bg-overlay",
  error: "bg-[#fde8e6] text-danger",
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

  const banner = notice && (
    <div className="shell pt-6">
      <div
        role={notice.tone === "error" ? "alert" : "status"}
        className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 ${NOTICE_COLOR[notice.tone]}`}
      >
        <span className="font-medium">{notice.message}</span>
        <button
          onClick={() => setNotice(null)}
          aria-label="Dismiss message"
          className="rounded p-1 hover:bg-black/5"
        >
          <CloseIcon />
        </button>
      </div>
    </div>
  );

  if (accounts.length === 0) {
    return (
      <>
        {banner}
        <ConnectFirst
          onUploaded={async ({ saved, notice, error }) => {
            if (error) setNotice({ tone: "error", message: [notice, error].filter(Boolean).join(" ") });
            else if (notice) setNotice({ tone: "success", message: notice });
            if (saved > 0) await refreshAccounts();
          }}
        />
      </>
    );
  }

  return (
    <>
      <SearchBar
        mail={accounts.some((a) => a.emailCount > 0 && a.provider !== "CALENDAR")}
        files={accounts.some((a) => a.fileCount > 0)}
        calendar={accounts.some((a) => a.provider === "CALENDAR" && a.emailCount > 0)}
      />
      {banner}
      <main className="shell grid flex-1 content-start items-start gap-6 py-6 sm:py-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <AccountsPanel
          accounts={accounts}
          setAccounts={setAccounts}
          refresh={refreshAccounts}
          onError={(message) => setNotice({ tone: "error", message })}
          onNotice={(message) => setNotice({ tone: "info", message })}
        />
        <EmailList
          accounts={accounts}
          revision={accounts.map((a) => `${a.id}:${a.emailCount}:${a.fileCount}:${a.provider === "CALENDAR" ? a.lastSyncedAt : ""}`).join()}
        />
      </main>
    </>
  );
}
