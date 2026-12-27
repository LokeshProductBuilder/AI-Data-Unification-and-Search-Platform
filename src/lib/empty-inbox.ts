import type { AccountSummary } from "@/app/api/accounts/route";

export interface EmptyInbox {
  title: string;
  detail: string;
  /** Offer to connect these providers. */
  connect: AccountSummary["provider"][];
  syncing: boolean;
}

const NAME = { GMAIL: "Gmail", OUTLOOK: "Outlook" } as const;

/** Explain why the inbox is empty and what to do about it. */
export function emptyInbox(
  accounts: Pick<AccountSummary, "provider" | "syncStatus">[],
  filter: "ALL" | AccountSummary["provider"],
): EmptyInbox {
  const shown = accounts.filter((a) => filter === "ALL" || a.provider === filter);
  const base = { connect: [], syncing: false };

  if (shown.length === 0) {
    return filter === "ALL"
      ? {
          ...base,
          title: "Connect your first mailbox",
          detail: "Your emails will show up here, ready to search. Access is read-only.",
          connect: ["GMAIL", "OUTLOOK"],
        }
      : {
          ...base,
          title: `No ${NAME[filter]} mailbox connected`,
          detail: "Connect one to see its emails here.",
          connect: [filter],
        };
  }
  if (shown.some((a) => a.syncStatus === "SYNCING" || a.syncStatus === "IDLE")) {
    return {
      ...base,
      title: "Fetching your emails",
      detail: "The first sync brings in up to 500 emails. They'll appear here on their own.",
      syncing: true,
    };
  }
  if (shown.some((a) => a.syncStatus === "FAILED")) {
    return {
      ...base,
      title: "The last sync didn't finish",
      detail: "Press Re-sync to try again. If it keeps failing, disconnect the mailbox and connect it again.",
    };
  }
  return {
    ...base,
    title: "No emails yet",
    detail: "This mailbox is empty. New mail will appear after the next sync.",
  };
}
