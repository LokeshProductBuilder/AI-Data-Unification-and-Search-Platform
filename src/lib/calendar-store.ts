import { prisma } from "@/lib/prisma";
import { openEmail } from "@/lib/email-crypto";
import { storeEmails } from "@/lib/email-store";
import { requestSync } from "@/lib/sync";
import type { RetrievedEmail } from "@/lib/search";
import type { NormalizedEmail } from "@/types";

const DAY_MS = 24 * 60 * 60_000;

/**
 * Make the saved events match the calendar. Meetings move and get cancelled, so
 * events that are gone are deleted. Only new or changed ones are embedded again.
 * Returns how many were saved.
 */
export async function replaceEvents(
  userId: string,
  accountId: string,
  events: NormalizedEmail[],
): Promise<number> {
  const saved = await prisma.email.findMany({
    where: { accountId },
    select: { id: true, externalId: true, subject: true, bodyText: true, receivedAt: true },
  });
  const current = new Set(events.map((event) => event.externalId));
  const gone = saved.filter((row) => !current.has(row.externalId)).map((row) => row.id);
  if (gone.length > 0) await prisma.email.deleteMany({ where: { accountId, id: { in: gone } } });

  const before = new Map(saved.map((row) => [row.externalId, openEmail(row)]));
  const changed = events.filter((event) => {
    const old = before.get(event.externalId);
    return (
      !old ||
      old.subject !== event.subject ||
      old.bodyText !== event.bodyText ||
      old.receivedAt.getTime() !== event.receivedAt.getTime()
    );
  });
  return storeEmails(userId, accountId, "CALENDAR", changed);
}

const STALE_MS = 15 * 60_000;

/** Old events give wrong answers about tomorrow, so opening the app refreshes them. */
export async function refreshStaleCalendars(userId: string, now = new Date()): Promise<void> {
  const stale = await prisma.connectedAccount.findMany({
    where: {
      userId,
      provider: "CALENDAR",
      syncStatus: "COMPLETED",
      lastSyncedAt: { lt: new Date(now.getTime() - STALE_MS) },
    },
    select: { id: true, provider: true },
  });
  if (stale.length > 0) await requestSync(stale);
}

const SCHEDULE_WORDS =
  /\b(calendar|schedule[ds]?|agenda|meetings?|meet|events?|appointments?|calls?|interviews?|birthdays?|visits?|today|tonight|tomorrow|yesterday|(this|next|last|coming) \w+|weekend|week|month|(mon|tues|wednes|thurs|fri|satur|sun)days?|(january|february|april|june|july|august|september|october|november|december)|when|what time|free|busy|available|upcoming|coming up|plans?|prepare)\b/i;

/** "What's on tomorrow?" shares no words with the event, so it needs the dates. */
export const asksAboutSchedule = (query: string) => SCHEDULE_WORDS.test(query);

/** Events from the past week and the next month, soonest first. */
export async function eventsAround(userId: string, now = new Date()): Promise<RetrievedEmail[]> {
  const today = new Date(now.getTime() - DAY_MS);
  const select = {
    id: true,
    provider: true,
    fromName: true,
    fromEmail: true,
    subject: true,
    snippet: true,
    bodyText: true,
    receivedAt: true,
  } as const;
  const [past, ahead] = await Promise.all([
    prisma.email.findMany({
      where: {
        userId,
        provider: "CALENDAR",
        receivedAt: { gte: new Date(now.getTime() - 8 * DAY_MS), lt: today },
      },
      orderBy: { receivedAt: "desc" },
      take: 10,
      select,
    }),
    prisma.email.findMany({
      where: {
        userId,
        provider: "CALENDAR",
        receivedAt: { gte: today, lte: new Date(now.getTime() + 31 * DAY_MS) },
      },
      orderBy: { receivedAt: "asc" },
      take: 40,
      select,
    }),
  ]);
  return [...past.reverse(), ...ahead].map((row) => ({ ...openEmail(row), similarity: 0 }));
}
