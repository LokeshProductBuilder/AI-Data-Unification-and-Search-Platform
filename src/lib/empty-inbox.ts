import type { AccountSummary } from "@/app/api/accounts/route";

export interface EmptyInbox {
  title: string;
  detail: string;
  /** Offer to connect this mailbox. */
  connect: "GMAIL" | "OUTLOOK" | null;
  syncing: boolean;
}

const NAME = { GMAIL: "Gmail", OUTLOOK: "Outlook", DRIVE: "Google Drive", CALENDAR: "Google Calendar", UPLOAD: "Uploads" } as const;

/** Explain why the inbox is empty and what to do about it. */
export function emptyInbox(
  accounts: Pick<AccountSummary, "provider" | "syncStatus">[],
  filter: "ALL" | AccountSummary["provider"],
): EmptyInbox {
  if (filter === "DRIVE" || filter === "UPLOAD") {
    return {
      title: filter === "DRIVE" ? "No Drive files yet" : "No uploaded files yet",
      detail: `Press “${filter === "DRIVE" ? "Choose Drive files" : "Upload files"}” in Your accounts to add some.`,
      connect: null,
      syncing: false,
    };
  }
  if (filter === "CALENDAR") {
    const events = accounts.filter((a) => a.provider === "CALENDAR");
    const failed = events.some((a) => a.syncStatus === "FAILED");
    const syncing = events.some((a) => a.syncStatus === "SYNCING" || a.syncStatus === "IDLE");
    return {
      title: failed ? "We couldn't get your events" : syncing ? "Getting your events" : "No events",
      detail: failed
        ? "Disconnect Google Calendar and connect it again."
        : syncing
          ? "They appear here on their own in a moment."
          : "There's nothing on your main calendar from three months back to six months ahead.",
      connect: null,
      syncing: syncing && !failed,
    };
  }

  const mailboxes = accounts.filter((a) => a.provider === "GMAIL" || a.provider === "OUTLOOK");
  const shown = mailboxes.filter((a) => filter === "ALL" || a.provider === filter);
  if (filter === "ALL" && mailboxes.length === 0) {
    return {
      title: "No mailbox connected",
      detail: "Connect Gmail to see emails here. You can still ask about your files and calendar.",
      connect: null,
      syncing: false,
    };
  }
  const base = { connect: null, syncing: false };

  if (filter !== "ALL" && shown.length === 0) {
    return {
      ...base,
      title: `No ${NAME[filter]} mailbox connected`,
      detail: "Connect one to see its emails here.",
      connect: filter === "GMAIL" || filter === "OUTLOOK" ? filter : null,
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
