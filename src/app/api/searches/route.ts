import { NextRequest, NextResponse } from "next/server";
import { requireUserId } from "@/lib/user";
import {
  clearRecentSearches,
  listSearches,
  parseQuery,
  setSearchSaved,
} from "@/lib/search-history";

export const dynamic = "force-dynamic";

/** The user's saved and recent questions. */
export async function GET() {
  try {
    const userId = await requireUserId();
    return NextResponse.json({ searches: await listSearches(userId) });
  } catch (e) {
    console.error("List searches failed:", e);
    return NextResponse.json({ error: "Failed to load searches" }, { status: 500 });
  }
}

/** Save or unsave a question. */
export async function PUT(req: NextRequest) {
  try {
    const userId = await requireUserId();
    const body = (await req.json().catch(() => null)) as {
      query?: unknown;
      saved?: unknown;
    } | null;
    const query = parseQuery(body?.query);
    if (!query || typeof body?.saved !== "boolean") {
      return NextResponse.json({ error: "Invalid search" }, { status: 400 });
    }
    return NextResponse.json({
      search: await setSearchSaved(userId, query, body.saved),
    });
  } catch (e) {
    console.error("Save search failed:", e);
    return NextResponse.json({ error: "Failed to save search" }, { status: 500 });
  }
}

/** Clear recent questions. Saved ones are kept. */
export async function DELETE() {
  try {
    await clearRecentSearches(await requireUserId());
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Clear searches failed:", e);
    return NextResponse.json({ error: "Failed to clear searches" }, { status: 500 });
  }
}
