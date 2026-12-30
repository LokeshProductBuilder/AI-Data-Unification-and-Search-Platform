import { NextRequest, NextResponse } from "next/server";
import { requireUserId } from "@/lib/user";
import { deleteSearch } from "@/lib/search-history";

export const dynamic = "force-dynamic";

/** Remove one saved or recent question. */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const deleted = await deleteSearch(await requireUserId(), id);
    return deleted
      ? NextResponse.json({ success: true })
      : NextResponse.json({ error: "Not found" }, { status: 404 });
  } catch (e) {
    console.error("Delete search failed:", e);
    return NextResponse.json({ error: "Failed to delete search" }, { status: 500 });
  }
}
