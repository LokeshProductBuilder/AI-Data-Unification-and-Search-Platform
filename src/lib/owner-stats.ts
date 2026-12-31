import { clerkClient } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { ownLogins } from "@/lib/owner";
import { placeLabel } from "@/lib/visits";

const DAY_MS = 24 * 60 * 60_000;

export interface MailboxStat {
  provider: "GMAIL" | "OUTLOOK" | "DRIVE" | "CALENDAR" | "UPLOAD";
  accountEmail: string;
  syncStatus: string;
  emailCount: number;
  fileCount: number;
  lastSyncedAt: string | null;
  syncError: string | null;
}

export interface PersonStat {
  name: string;
  email: string;
  joinedAt: string;
  lastActiveAt: string | null;
  place: string;
  device: string | null;
  questionsToday: number;
  questionsKept: number;
  mailboxes: MailboxStat[];
}

export interface VisitStat {
  at: string;
  page: string;
  from: string | null;
  place: string;
}

export interface OwnerStats {
  visitsToday: number;
  siteVisits: number;
  demoVisits: number;
  people: number;
  gmail: number;
  outlook: number;
  drive: number;
  calendar: number;
  uploads: number;
  questionsToday: number;
  signInsAvailable: boolean;
  peopleList: PersonStat[];
  visits: VisitStat[];
}

function iso(value: Date | number | null | undefined): string | null {
  if (value == null) return null;
  return new Date(value).toISOString();
}

/** Everything the owner page shows. Never includes email text or questions. */
export async function loadOwnerStats(now = new Date()): Promise<OwnerStats> {
  const since = new Date(now.getTime() - DAY_MS);
  const [users, visits, visitGroups, visitsToday] = await Promise.all([
    prisma.user.findMany({
      where: { clerkId: { notIn: ownLogins() } },
      orderBy: { createdAt: "desc" },
      select: {
        clerkId: true,
        name: true,
        email: true,
        createdAt: true,
        connectedAccounts: {
          orderBy: { createdAt: "asc" },
          select: {
            provider: true,
            accountEmail: true,
            syncStatus: true,
            lastSyncedAt: true,
            syncError: true,
            _count: { select: { emails: true, files: true } },
          },
        },
        searchRateLimit: { select: { dayStart: true, dayCount: true } },
        _count: { select: { searches: true } },
      },
    }),
    prisma.siteVisit.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { createdAt: true, page: true, referrer: true, country: true, city: true },
    }),
    prisma.siteVisit.groupBy({ by: ["page"], _count: { _all: true } }),
    prisma.siteVisit.count({ where: { createdAt: { gte: since } } }),
  ]);

  const places = new Map<string, { place: string; device: string | null; lastActiveAt: string | null }>();
  let signInsAvailable = true;
  try {
    const clerk = await clerkClient();
    await Promise.all(
      users.map(async (user) => {
        const sessions = await clerk.sessions.getSessionList({
          userId: user.clerkId,
          limit: 10,
        });
        const latest = [...sessions.data].sort((a, b) => b.lastActiveAt - a.lastActiveAt)[0];
        const activity = latest?.latestActivity;
        const device = activity
          ? [activity.isMobile ? "Phone" : "Computer", activity.browserName].filter(Boolean).join(", ")
          : null;
        places.set(user.clerkId, {
          place: placeLabel(activity?.city, activity?.country),
          device,
          lastActiveAt: iso(latest?.lastActiveAt),
        });
      }),
    );
  } catch (e) {
    signInsAvailable = false;
    console.error("Could not load sign-in places:", e);
  }

  const peopleList: PersonStat[] = users.map((user) => {
    const signIn = places.get(user.clerkId);
    const limit = user.searchRateLimit;
    const questionsToday =
      limit && now.getTime() - limit.dayStart.getTime() < DAY_MS ? limit.dayCount : 0;
    return {
      name: user.name?.trim() || "No name",
      email: user.email || "No email",
      joinedAt: user.createdAt.toISOString(),
      lastActiveAt: signIn?.lastActiveAt ?? null,
      place: signIn?.place ?? "Unknown",
      device: signIn?.device ?? null,
      questionsToday,
      questionsKept: user._count.searches,
      mailboxes: user.connectedAccounts.map((account) => ({
        provider: account.provider,
        accountEmail: account.accountEmail,
        syncStatus: account.syncStatus,
        emailCount: account._count.emails,
        fileCount: account._count.files,
        lastSyncedAt: iso(account.lastSyncedAt),
        syncError: account.syncError,
      })),
    };
  });

  const countFor = (page: string) =>
    visitGroups.find((group) => group.page === page)?._count._all ?? 0;

  return {
    visitsToday,
    siteVisits: countFor("site"),
    demoVisits: countFor("demo"),
    people: users.length,
    gmail: users.filter((user) => user.connectedAccounts.some((a) => a.provider === "GMAIL")).length,
    outlook: users.filter((user) => user.connectedAccounts.some((a) => a.provider === "OUTLOOK")).length,
    drive: users.filter((user) => user.connectedAccounts.some((a) => a.provider === "DRIVE")).length,
    calendar: users.filter((user) => user.connectedAccounts.some((a) => a.provider === "CALENDAR")).length,
    uploads: users.filter((user) => user.connectedAccounts.some((a) => a.provider === "UPLOAD")).length,
    questionsToday: peopleList.reduce((sum, person) => sum + person.questionsToday, 0),
    signInsAvailable,
    peopleList,
    visits: visits.map((visit) => ({
      at: visit.createdAt.toISOString(),
      page: visit.page,
      from: visit.referrer,
      place: placeLabel(visit.city, visit.country),
    })),
  };
}
