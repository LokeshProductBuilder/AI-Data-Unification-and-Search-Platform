"use client";

import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { AccountSummary } from "@/app/api/accounts/route";
import { ProviderBadge } from "@/components/provider-badge";
import { FilesSection } from "@/components/files-section";
import { formatFullDate } from "@/lib/format";

function statusText({ provider, syncStatus, emailCount, fileCount }: AccountSummary): string {
  if (provider === "DRIVE" || provider === "UPLOAD") {
    const count = fileCount ?? 0;
    return `${count.toLocaleString()} file${count === 1 ? "" : "s"}`;
  }
  if (syncStatus === "FAILED") return "Couldn't update";
  const unit = provider === "CALENDAR" ? "event" : "email";
  const count = `${emailCount.toLocaleString()} ${unit}${emailCount === 1 ? "" : "s"}`;
  if (syncStatus === "COMPLETED") return count;
  return emailCount > 0 ? `${count} so far…` : `Getting your ${unit}s…`;
}

const SOURCES = [
  { provider: "GMAIL", href: "/api/connect/gmail", name: "Gmail" },
  { provider: "DRIVE", href: "/api/connect/drive", name: "Google Drive" },
  { provider: "CALENDAR", href: "/api/connect/calendar", name: "Google Calendar" },
  { provider: "OUTLOOK", href: "/api/connect/outlook", name: "Outlook" },
] as const;

const usesGoogle = ({ provider }: AccountSummary) =>
  provider === "GMAIL" || provider === "DRIVE" || provider === "CALENDAR";

export function AccountsPanel({
  accounts,
  setAccounts,
  refresh,
  onError,
  onNotice,
}: {
  accounts: AccountSummary[];
  setAccounts: Dispatch<SetStateAction<AccountSummary[]>>;
  refresh: () => Promise<void>;
  onError: (message: string) => void;
  onNotice: (message: string) => void;
}) {
  const [resyncing, setResyncing] = useState(false);
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null);
  const [asking, setAsking] = useState<AccountSummary | null>(null);
  const [expanded, setExpanded] = useState(false);
  const confirmDialog = useRef<HTMLDialogElement | null>(null);

  // Gmail, Drive and Calendar on one Google account share one permission at Google.
  const sharesGoogle = (account: AccountSummary) =>
    accounts.some(
      (a) =>
        a.id !== account.id &&
        usesGoogle(a) &&
        usesGoogle(account) &&
        a.accountEmail === account.accountEmail,
    );

  const disconnect = async (account: AccountSummary) => {
    setDisconnectingId(account.id);
    try {
      const res = await fetch(`/api/accounts/${account.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Disconnect failed");
      const { accessEnded } = (await res.json()) as { accessEnded: boolean };
      if (usesGoogle(account) && !accessEnded && !sharesGoogle(account)) {
        onError(
          "Unify deleted its copy, but Google didn't confirm that its access ended. You can remove Unify at myaccount.google.com/connections.",
        );
      }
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

  // Phones fold the panel away so the inbox isn't pushed down, unless something is wrong.
  const connected = new Set(accounts.map((a) => a.provider));
  const toAdd = SOURCES.filter((source) => !connected.has(source.provider));
  // Files are always picked from one Drive, so a second one wouldn't add anything.
  const second = SOURCES.filter(
    (source) => connected.has(source.provider) && source.provider !== "DRIVE",
  );
  const hasMail = accounts.some((a) => a.provider === "GMAIL" || a.provider === "OUTLOOK");
  const hasCalendar = accounts.some((a) => a.provider === "CALENDAR");
  const checkLabel = !hasCalendar
    ? "Check for new mail"
    : hasMail
      ? "Check for new mail and events"
      : "Check for new events";
  const failed = accounts.some((a) => a.syncStatus === "FAILED");
  const shown = expanded || failed;

  return (
    <aside aria-label="Your accounts" className="rounded-2xl bg-bg-raised p-4 sm:p-5 lg:order-last">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold tracking-tight">Your accounts</h2>
        {!failed && (
          <button
            onClick={() => setExpanded(!expanded)}
            aria-expanded={shown}
            className="rounded px-1 font-medium text-accent hover:underline lg:hidden"
          >
            {shown ? "Hide" : "Manage"}
          </button>
        )}
      </div>
      <div className={shown ? "" : "hidden lg:block"}>
        <ul className="mt-1 divide-y divide-border-subtle">
          {accounts.map((a) => (
            <li key={a.id} className="py-3">
              <div className="flex items-center gap-2.5">
                <ProviderBadge provider={a.provider} />
                <span className="min-w-0 flex-1 truncate" title={a.accountEmail}>
                  {a.accountEmail}
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2 text-sm">
                <span
                  className={a.syncStatus === "FAILED" ? "text-danger" : "text-fg-muted"}
                  title={
                    a.syncError ??
                    (a.lastSyncedAt
                      ? `Last checked ${formatFullDate(a.lastSyncedAt)}`
                      : undefined)
                  }
                >
                  {(a.syncStatus === "SYNCING" || a.syncStatus === "IDLE") && (
                    <span className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-accent" />
                  )}
                  {statusText(a)}
                </span>
                <button
                  onClick={() => {
                    setAsking(a);
                    confirmDialog.current?.showModal();
                  }}
                  disabled={disconnectingId === a.id}
                  aria-label={a.provider === "UPLOAD" ? "Remove all uploaded files" : `Disconnect ${a.accountEmail}`}
                  className="rounded px-1 py-0.5 text-fg-muted underline-offset-2 hover:text-danger hover:underline disabled:opacity-50"
                >
                  {a.provider === "UPLOAD"
                    ? disconnectingId === a.id
                      ? "Removing…"
                      : "Remove all"
                    : disconnectingId === a.id
                      ? "Disconnecting…"
                      : "Disconnect"}
                </button>
              </div>
            </li>
          ))}
        </ul>

        {(hasMail || hasCalendar) && (
          <button onClick={resync} disabled={resyncing} className="btn btn-plain mt-1 w-full">
            {resyncing ? "Checking…" : checkLabel}
          </button>
        )}
        <FilesSection
          drive={accounts.some((a) => a.provider === "DRIVE")}
          revision={accounts.map((a) => `${a.id}:${a.fileCount}`).join()}
          onChanged={() => void refresh()}
          onNotice={onNotice}
          onError={onError}
        />
        {toAdd.length > 0 && (
          <p className="mt-4 flex flex-wrap justify-center gap-x-6 gap-y-2">
            {toAdd.map(({ href, name }) => (
              <a key={href} href={href} className="font-medium text-accent hover:underline">
                Add {name}
              </a>
            ))}
          </p>
        )}
        {second.length > 0 && (
          <details className="mt-4 text-center text-sm">
            <summary className="cursor-pointer rounded text-fg-muted hover:text-fg">
              Use a second account
            </summary>
            <p className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-2">
              {second.map(({ href, name }) => (
                <a key={href} href={href} className="font-medium text-accent hover:underline">
                  Another {name}
                </a>
              ))}
            </p>
          </details>
        )}
      </div>

      <dialog
        ref={confirmDialog}
        aria-labelledby="disconnect-title"
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl p-6 text-fg"
      >
        <h2 id="disconnect-title" className="text-xl font-bold tracking-tight">
          {asking?.provider === "UPLOAD"
            ? "Remove all uploaded files?"
            : asking?.provider === "DRIVE"
            ? "Disconnect Google Drive?"
            : asking?.provider === "CALENDAR"
              ? "Disconnect Google Calendar?"
              : "Disconnect this mailbox?"}
        </h2>
        <p className="mt-2 text-fg-muted">
          {asking?.provider === "UPLOAD" ? (
            <>
              Unify will delete its copy of every file you uploaded. The files on your device
              aren&apos;t touched.
            </>
          ) : asking?.provider === "DRIVE" ? (
            <>
              Unify will delete its copy of the files you picked
              {asking.fileCount > 0
                ? ` (${asking.fileCount.toLocaleString()} file${asking.fileCount === 1 ? "" : "s"})`
                : ""}
              . The files in Google Drive aren&apos;t touched.
            </>
          ) : asking?.provider === "CALENDAR" ? (
            <>
              Unify will delete its copy of your events. Your calendar itself isn&apos;t
              touched.
            </>
          ) : (
            <>
              Unify will delete its copy of {asking?.accountEmail}
              {asking && asking.emailCount > 0
                ? ` (${asking.emailCount.toLocaleString()} email${asking.emailCount === 1 ? "" : "s"})`
                : ""}
              {asking?.provider === "GMAIL" && !sharesGoogle(asking) ? " and end its access to your Gmail" : ""}. The
              emails in the mailbox itself aren&apos;t touched.
            </>
          )}
          {asking && sharesGoogle(asking) &&
            " Google will keep listing Unify until you disconnect everything that uses this Google account."}
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button onClick={() => confirmDialog.current?.close()} className="btn btn-plain">
            Keep it
          </button>
          <button
            onClick={() => {
              confirmDialog.current?.close();
              if (asking) void disconnect(asking);
            }}
            className="btn bg-danger text-white hover:bg-[#8f1d17]"
          >
            {asking?.provider === "UPLOAD" ? "Remove all" : "Disconnect"}
          </button>
        </div>
      </dialog>
    </aside>
  );
}
