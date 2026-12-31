export interface ConnectNotice {
  tone: "success" | "info" | "error";
  message: string;
}

const NOTICES = {
  gmail_connected: {
    tone: "success",
    message: "Gmail connected. Your emails will appear here as they sync.",
  },
  outlook_connected: {
    tone: "success",
    message: "Outlook connected. Your emails will appear here as they sync.",
  },
  drive_connected: {
    tone: "success",
    message: "Google Drive connected. Choose the files Unify can read.",
  },
  calendar_connected: {
    tone: "success",
    message: "Google Calendar connected. Your events will be ready to ask about in a moment.",
  },
  gmail_not_allowed: {
    tone: "error",
    message:
      "Google didn't give Unify access to your email. Please add Gmail again and tick the Gmail box on Google's page.",
  },
  calendar_not_allowed: {
    tone: "error",
    message:
      "Google didn't give Unify access to your calendar. Please add Google Calendar again and tick the calendar box on Google's page.",
  },
  drive_not_allowed: {
    tone: "error",
    message:
      "Google didn't give Unify access to Drive. Please add Google Drive again and tick the Google Drive box on Google's page.",
  },
  cancelled: {
    tone: "info",
    message: "You cancelled before finishing, so no mailbox was connected.",
  },
  state_mismatch: {
    tone: "error",
    message: "That connection link expired. Please try connecting again.",
  },
  missing_code: {
    tone: "error",
    message: "The sign-in didn't finish. Please try connecting again.",
  },
  outlook_soon: {
    tone: "info",
    message: "Outlook is coming soon. For now, Unify works with Gmail, Google Drive and Google Calendar.",
  },
  unavailable: {
    tone: "info",
    message: "Connecting this kind of mailbox isn't switched on yet. Please check back soon.",
  },
  error: {
    tone: "error",
    message: "We couldn't connect that mailbox. Please try again.",
  },
} satisfies Record<string, ConnectNotice>;

export type ConnectStatus = keyof typeof NOTICES;

/** The message for a `?connect=` status, or null if it isn't one of ours. */
export function connectNotice(status: string | undefined): ConnectNotice | null {
  return status && Object.hasOwn(NOTICES, status)
    ? NOTICES[status as ConnectStatus]
    : null;
}

/** Map a provider's OAuth `error` parameter to a status. */
export function oauthErrorStatus(error: string): ConnectStatus {
  return error === "access_denied" ? "cancelled" : "error";
}
