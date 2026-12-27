import { prisma } from "@/lib/prisma";
import type { SearchHistoryItem } from "@/types";

export const MAX_QUERY_LENGTH = 500;
const MAX_RECENT = 10;

const select = { id: true, query: true, saved: true } as const;

/** Trim and validate a question from a request body. Null if it's unusable. */
export function parseQuery(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const query = value.replace(/\0/g, "").trim();
  return query && query.length <= MAX_QUERY_LENGTH ? query : null;
}

/** Saved questions first, then recent ones, each newest first. */
export async function listSearches(userId: string): Promise<SearchHistoryItem[]> {
  return prisma.searchEntry.findMany({
    where: { userId },
    orderBy: [{ saved: "desc" }, { lastUsedAt: "desc" }],
    select,
  });
}

/** Remember a question, dropping the oldest unsaved ones past the limit. */
export async function recordSearch(userId: string, query: string): Promise<void> {
  await prisma.searchEntry.upsert({
    where: { userId_query: { userId, query } },
    create: { userId, query },
    update: { lastUsedAt: new Date() },
  });
  await pruneRecent(userId);
}

export async function setSearchSaved(
  userId: string,
  query: string,
  saved: boolean,
): Promise<SearchHistoryItem> {
  const entry = await prisma.searchEntry.upsert({
    where: { userId_query: { userId, query } },
    create: { userId, query, saved },
    update: { saved },
    select,
  });
  if (!saved) await pruneRecent(userId);
  return entry;
}

async function pruneRecent(userId: string): Promise<void> {
  const old = await prisma.searchEntry.findMany({
    where: { userId, saved: false },
    orderBy: { lastUsedAt: "desc" },
    skip: MAX_RECENT,
    select: { id: true },
  });
  if (old.length === 0) return;
  await prisma.searchEntry.deleteMany({
    // Checked again here in case one was saved in the meantime.
    where: { id: { in: old.map((entry) => entry.id) }, saved: false },
  });
}

/** Remove one entry. Returns false if the user has no such entry. */
export async function deleteSearch(userId: string, id: string): Promise<boolean> {
  const { count } = await prisma.searchEntry.deleteMany({ where: { id, userId } });
  return count > 0;
}

/** Clear recent questions, keeping the saved ones. */
export async function clearRecentSearches(userId: string): Promise<void> {
  await prisma.searchEntry.deleteMany({ where: { userId, saved: false } });
}
