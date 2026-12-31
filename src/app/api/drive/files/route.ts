import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/user";
import { getValidAccessToken } from "@/lib/tokens";
import { isDriveFileId, MAX_DRIVE_PICK, readPickedFile } from "@/lib/drive";
import { MAX_FILES, storeFiles } from "@/lib/file-store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();
    const body = (await req.json().catch(() => null)) as { fileIds?: unknown } | null;
    const fileIds = Array.isArray(body?.fileIds)
      ? [...new Set(body.fileIds.filter((id): id is string => typeof id === "string" && isDriveFileId(id)))]
      : [];
    if (fileIds.length === 0 || fileIds.length > MAX_DRIVE_PICK) {
      return NextResponse.json(
        { error: `Pick between 1 and ${MAX_DRIVE_PICK} files.` },
        { status: 400 },
      );
    }

    const account = await prisma.connectedAccount.findFirst({
      where: { userId, provider: "DRIVE" },
      orderBy: { createdAt: "desc" },
    });
    if (!account) {
      return NextResponse.json({ error: "Connect Google Drive first." }, { status: 400 });
    }

    const already = await prisma.driveFile.count({ where: { userId } });
    const existing = await prisma.driveFile.findMany({
      where: { accountId: account.id, externalId: { in: fileIds } },
      select: { externalId: true },
    });
    const known = new Set(existing.map((file) => file.externalId));
    const fresh = fileIds.filter((id) => !known.has(id));
    if (already + fresh.length > MAX_FILES) {
      return NextResponse.json(
        { error: `Unify can keep up to ${MAX_FILES} files. Remove one first.` },
        { status: 400 },
      );
    }

    const { accessToken } = await getValidAccessToken(account);
    const picked = [];
    let skipped = 0;
    for (const fileId of fileIds) {
      try {
        const file = await readPickedFile(accessToken, fileId);
        if (file) picked.push(file);
        else skipped += 1;
      } catch (e) {
        console.error("Could not read a picked Drive file:", e);
        skipped += 1;
      }
    }

    const saved = await storeFiles(userId, account.id, picked);
    return NextResponse.json({ saved, skipped });
  } catch (e) {
    console.error("Save Drive files failed:", e);
    return NextResponse.json({ error: "Couldn't save those files." }, { status: 500 });
  }
}
