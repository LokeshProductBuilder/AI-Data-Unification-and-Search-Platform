import { prisma } from "@/lib/prisma";

export const SEARCHES_PER_WINDOW = 10;
const WINDOW_MS = 60_000;

/**
 * Count one search for the user. Returns 0 if it's allowed, or the number of
 * seconds to wait if they've used up the current one-minute window. A single
 * statement does the counting, so parallel requests can't slip past the limit.
 */
export async function takeSearchSlot(
  userId: string,
  now = new Date(),
): Promise<number> {
  const expired = new Date(now.getTime() - WINDOW_MS);
  const [row] = await prisma.$queryRaw<{ windowStart: Date; count: number }[]>`
    INSERT INTO "SearchRateLimit" AS r ("userId", "windowStart", "count")
    VALUES (${userId}, ${now}, 1)
    ON CONFLICT ("userId") DO UPDATE SET
      "count" = CASE WHEN r."windowStart" <= ${expired} THEN 1 ELSE r."count" + 1 END,
      "windowStart" = CASE WHEN r."windowStart" <= ${expired} THEN ${now} ELSE r."windowStart" END
    RETURNING "windowStart", "count"
  `;
  if (row.count <= SEARCHES_PER_WINDOW) return 0;
  const waitMs = row.windowStart.getTime() + WINDOW_MS - now.getTime();
  return Math.max(1, Math.ceil(waitMs / 1000));
}
