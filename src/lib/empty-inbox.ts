import type { AccountSummary } from "@/app/api/accounts/route";

export interface EmptyInbox {
  title: string;
  detail: string;
  /** Offer to connect this provider. */
  connect: AccountSummary["provider"] | null;
  syncing: boolean;
}

const NAME = { GMAIL: "Gmail", OUTLOOK: "Outlook" } as const;

/** Explain why the inbox is empty and what to do about it. */
export function emptyInbox(
  accounts: Pick<AccountSummary, "provider" | "syncStatus">[],
  filter: "ALL" | AccountSummary["provider"],
): EmptyInbox {
  const shown = accounts.filter((a) => filter === "ALL" || a.provider === filter);
  const base = { connect: null, syncing: false };

  if (filter !== "ALL" && shown.length === 0) {
    return {
      ...base,
      title: `No ${NAME[filter]} mailbox connected`,
      detail: "Connect one to see its emails here.",
      connect: filter,
    };
  }
  if (shown.some((a) => a.syncStatus === "SYNCING" || a.syncStatus === "IDLE")) {
    return {
      ...base,
      title: "Getting your emails",
      detail: "The newest appear here on their own in under a minute. Getting all 500 can take about 6 minutes, and you can close this page.",
      syncing: true,
    };
  }
  if (shown.some((a) => a.syncStatus === "FAILED")) {
    return {
      ...base,
      title: "We couldn't get your emails",
      detail: "Press “Check for new mail” to try again. If it keeps failing, disconnect the mailbox and connect it again.",
    };
  }
  return {
    ...base,
    title: "No emails yet",
    detail: "This mailbox is empty. Press “Check for new mail” when something arrives.",
  };
}
