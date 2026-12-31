import type { AccountSummary } from "@/app/api/accounts/route";

export type SourceFilter = "ALL" | AccountSummary["provider"];

const ORDER = ["GMAIL", "OUTLOOK", "CALENDAR", "DRIVE", "UPLOAD"] as const;
const LABEL: Record<SourceFilter, string> = {
  ALL: "All mail",
  GMAIL: "Gmail",
  OUTLOOK: "Outlook",
  CALENDAR: "Calendar",
  DRIVE: "Drive",
  UPLOAD: "Uploads",
};

/** One tab for each connected source, and "All mail" once there are two kinds. */
export function sourceTabs(
  accounts: Pick<AccountSummary, "provider">[],
): { key: SourceFilter; label: string }[] {
  const has = (provider: AccountSummary["provider"]) =>
    accounts.some((account) => account.provider === provider);
  const keys: SourceFilter[] = ORDER.filter(has);
  if (has("GMAIL") && has("OUTLOOK")) keys.unshift("ALL");
  return keys.map((key) => ({ key, label: LABEL[key] }));
}

/** Soonest first for what's ahead, then most recent first for what's over. */
export function splitEvents<T extends { receivedAt: string }>(
  events: T[],
  now = new Date(),
): { upcoming: T[]; past: T[] } {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const time = (event: T) => new Date(event.receivedAt).getTime();
  return {
    upcoming: events.filter((e) => time(e) >= today).sort((a, b) => time(a) - time(b)),
    past: events.filter((e) => time(e) < today).sort((a, b) => time(b) - time(a)),
  };
}
