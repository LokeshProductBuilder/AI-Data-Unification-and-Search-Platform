import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/user";

export const dynamic = "force-dynamic";

/** Remove Unify's copy of one file. The original isn't touched. */
export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const userId = await requireUserId();
    const file = await prisma.driveFile.findFirst({
      where: { id, userId },
      select: { id: true, accountId: true },
    });
    if (!file) return NextResponse.json({ error: "Not found" }, { status: 404 });
    await prisma.driveFile.delete({ where: { id: file.id } });
    // Uploads have nothing to stay connected to once the last one is gone.
    await prisma.connectedAccount.deleteMany({
      where: { id: file.accountId, userId, provider: "UPLOAD", files: { none: {} } },
    });
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("Delete file failed:", e);
    return NextResponse.json({ error: "Couldn't remove that file." }, { status: 500 });
  }
}
