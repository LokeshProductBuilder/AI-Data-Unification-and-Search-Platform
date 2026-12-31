import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { encrypt } from "@/lib/crypto";
import { requireUserId } from "@/lib/user";
import { MAX_FILE_CHARS, MAX_FILES, openFile, storeFiles } from "@/lib/file-store";
import { readFileText, uploadType } from "@/lib/read-file";
import { safeText } from "@/lib/text";
import { MAX_UPLOAD_BYTES } from "@/lib/upload-limits";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const UPLOADS = "Uploaded files";

/** Every saved file, uploaded or picked from Drive. */
export async function GET() {
  try {
    const userId = await requireUserId();
    const files = await prisma.driveFile.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { id: true, name: true },
    });
    return NextResponse.json({ files: files.map(openFile) });
  } catch (e) {
    console.error("List files failed:", e);
    return NextResponse.json({ error: "Failed to load files" }, { status: 500 });
  }
}

const refuse = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Upload one file. */
export async function POST(req: NextRequest) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return refuse("Please sign in again.", 401);
  }

  try {
    const file = (await req.formData().catch(() => null))?.get("file");
    if (!(file instanceof File)) return refuse("Choose a file to upload.");
    const type = uploadType(file.name);
    if (!type) return refuse("Unify can read PDF, Word (.docx), text, Markdown and CSV files.");
    if (file.size > MAX_UPLOAD_BYTES) return refuse("That file is over 4 MB.");

    const bytes = new Uint8Array(await file.arrayBuffer());
    // Uploading the same file again replaces it instead of adding a copy.
    const externalId = createHash("sha256").update(bytes).digest("hex");
    let text: string;
    try {
      text = (await readFileText(type, bytes)).trim();
    } catch (e) {
      console.error("Could not read an uploaded file:", (e as Error).name);
      return refuse("Unify couldn't open that file. It may be damaged or have a password.");
    }
    if (!text) return refuse("That file has no text Unify can read. It may be a scan or a picture.");

    const others = await prisma.driveFile.count({ where: { userId, NOT: { externalId } } });
    if (others >= MAX_FILES) {
      return refuse(`Unify can keep up to ${MAX_FILES} files. Remove one first.`);
    }

    const account = await prisma.connectedAccount.upsert({
      where: {
        userId_provider_accountEmail: { userId, provider: "UPLOAD", accountEmail: UPLOADS },
      },
      // There's no outside service, so there's no access to keep.
      create: {
        userId,
        provider: "UPLOAD",
        accountEmail: UPLOADS,
        accessToken: encrypt(""),
        syncStatus: "COMPLETED",
      },
      update: {},
    });
    const name = safeText(file.name.trim(), 300);
    await storeFiles(userId, account.id, [
      { externalId, name, mimeType: type, bodyText: text, modifiedAt: new Date() },
    ]);
    return NextResponse.json({ name, cut: text.length > MAX_FILE_CHARS });
  } catch (e) {
    console.error("Upload failed:", e);
    return refuse("Couldn't save that file. Please try again.", 500);
  }
}
