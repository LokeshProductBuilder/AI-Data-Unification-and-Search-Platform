import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { openEmail } from "@/lib/email-crypto";
import { requireUserId } from "@/lib/user";
import type { Provider } from "@prisma/client";
import type { EmailListItem } from "@/types";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 500;

/**
 * Paginated, date-sorted email list for the signed-in user.
 * Cursor-based: pass ?cursor=<id> to fetch the next page. `total` counts every
 * matching email. ?limit=<n> lets the client refresh all it has loaded at once.
 */
export async function GET(req: NextRequest) {
  try {
    const userId = await requireUserId();
    const { searchParams } = new URL(req.url);
    const cursor = searchParams.get("cursor");
    const providerParam = searchParams.get("provider");
    const provider =
      providerParam === "GMAIL" || providerParam === "OUTLOOK"
        ? (providerParam as Provider)
        : undefined;

    const requested = Math.floor(Number(searchParams.get("limit")));
    const limit = requested > 0 ? Math.min(requested, MAX_PAGE_SIZE) : PAGE_SIZE;
    // Calendar events are saved next to the emails, but don't belong in the inbox.
    const where = { userId, provider: provider ?? { not: "CALENDAR" as const } };

    const [rows, total] = await Promise.all([
      prisma.email.findMany({
        where,
        orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: {
          id: true,
          provider: true,
          fromName: true,
          fromEmail: true,
          subject: true,
          snippet: true,
          receivedAt: true,
          isRead: true,
        },
      }),
      prisma.email.count({ where }),
    ]);

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;

    const emails: EmailListItem[] = page.map((e) => ({
      ...openEmail(e),
      receivedAt: e.receivedAt.toISOString(),
    }));

    return NextResponse.json({
      emails,
      total,
      nextCursor: hasMore ? page[page.length - 1].id : null,
    });
  } catch (e) {
    console.error("List emails failed:", e);
    return NextResponse.json({ error: "Failed to load emails" }, { status: 500 });
  }
}
