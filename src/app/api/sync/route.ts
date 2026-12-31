import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/user";
import { requestSync } from "@/lib/sync";

/** Re-trigger a sync for all of the signed-in user's connected accounts. */
export async function POST() {
  try {
    const userId = await requireUserId();
    const accounts = await prisma.connectedAccount.findMany({
      where: { userId, provider: { notIn: ["DRIVE", "UPLOAD"] } },
      select: { id: true, provider: true },
    });

    if (accounts.length === 0) {
      return NextResponse.json({ ok: false, error: "No connected accounts" }, { status: 400 });
    }

    await requestSync(accounts);

    return NextResponse.json({ ok: true, queued: accounts.length });
  } catch (e) {
    console.error("Sync trigger failed:", e);
    return NextResponse.json({ ok: false, error: "Failed to queue sync" }, { status: 500 });
  }
}
