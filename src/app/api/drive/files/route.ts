import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUserId } from "@/lib/user";
import { getValidAccessToken } from "@/lib/tokens";
import { isDriveFileId, MAX_DRIVE_FILES, MAX_DRIVE_PICK, readPickedFile } from "@/lib/drive";
import { openDriveFile, storeDriveFiles } from "@/lib/drive-store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    const userId = await requireUserId();
    const files = await prisma.driveFile.findMany({
      where: { userId },
      orderBy: { modifiedAt: "desc" },
      select: { id: true, name: true, snippet: true, bodyText: true, modifiedAt: true },
    });
    return NextResponse.json({
      files: files.map((file) => {
        const open = openDriveFile(file);
        return { id: open.id, name: open.name, modifiedAt: open.modifiedAt.toISOString() };
      }),
    });
  } catch (e) {
    console.error("List Drive files failed:", e);
    return NextResponse.json({ error: "Failed to load files" }, { status: 500 });
  }
}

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
    if (already + fresh.length > MAX_DRIVE_FILES) {
      return NextResponse.json(
        { error: `Unify can keep up to ${MAX_DRIVE_FILES} Drive files. Remove one first.` },
        { status: 400 },
      );
    }

    const { accessToken } = await getValidAccessToken(account);
    const picked = [];
    let skipped = 0;
    for (const fileId of fileIds) {
      try {
        const file = await readPickedFile(accessToken, fileId);
        if (file?.bodyText) picked.push(file);
        else skipped += 1;
      } catch (e) {
        console.error("Could not read a picked Drive file:", e);
        skipped += 1;
      }
    }

    const saved = await storeDriveFiles(userId, account.id, picked);
    return NextResponse.json({ saved, skipped });
  } catch (e) {
    console.error("Save Drive files failed:", e);
    return NextResponse.json({ error: "Couldn't save those files." }, { status: 500 });
  }
}
