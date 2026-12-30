import { prisma } from "@/lib/prisma";

export const SEARCHES_PER_WINDOW = 10;
export const SEARCHES_PER_DAY = 30;
const WINDOW_MS = 60_000;
const DAY_MS = 24 * 60 * 60_000;

/**
 * Count one search for the user. Returns 0 if it's allowed, or the number of
 * seconds to wait if they've used up the current minute or day. A single
 * statement does the counting, so parallel requests can't slip past the limits.
 * Searches turned away by the minute limit don't use up the day's.
 */
export async function takeSearchSlot(
  userId: string,
  now = new Date(),
): Promise<number> {
  const expired = new Date(now.getTime() - WINDOW_MS);
  const dayExpired = new Date(now.getTime() - DAY_MS);
  const [row] = await prisma.$queryRaw<
    { windowStart: Date; count: number; dayStart: Date; dayCount: number }[]
  >`
    INSERT INTO "SearchRateLimit" AS r ("userId", "windowStart", "count", "dayStart", "dayCount")
    VALUES (${userId}, ${now}, 1, ${now}, 1)
    ON CONFLICT ("userId") DO UPDATE SET
      "count" = CASE WHEN r."windowStart" <= ${expired} THEN 1 ELSE r."count" + 1 END,
      "windowStart" = CASE WHEN r."windowStart" <= ${expired} THEN ${now} ELSE r."windowStart" END,
      "dayCount" = CASE
        WHEN r."dayStart" <= ${dayExpired} THEN 1
        WHEN r."windowStart" > ${expired} AND r."count" >= ${SEARCHES_PER_WINDOW} THEN r."dayCount"
        ELSE r."dayCount" + 1
      END,
      "dayStart" = CASE WHEN r."dayStart" <= ${dayExpired} THEN ${now} ELSE r."dayStart" END
    RETURNING "windowStart", "count", "dayStart", "dayCount"
  `;
  const secondsLeft = (start: Date, length: number) =>
    Math.max(1, Math.ceil((start.getTime() + length - now.getTime()) / 1000));

  if (row.dayCount > SEARCHES_PER_DAY) return secondsLeft(row.dayStart, DAY_MS);
  if (row.count > SEARCHES_PER_WINDOW) return secondsLeft(row.windowStart, WINDOW_MS);
  return 0;
}

/** What to tell someone who has to wait. */
export function limitMessage(waitSeconds: number): string {
  if (waitSeconds <= WINDOW_MS / 1000) {
    const unit = waitSeconds === 1 ? "second" : "seconds";
    return `That's a lot of searches at once. Try again in ${waitSeconds} ${unit}.`;
  }
  const hours = Math.ceil(waitSeconds / 3600);
  const wait = hours === 1 ? "within an hour" : `in about ${hours} hours`;
  return `You've asked ${SEARCHES_PER_DAY} questions today, which is the limit. You can ask more ${wait}.`;
}
