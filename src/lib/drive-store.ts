import { prisma } from "@/lib/prisma";
import { decrypt, encrypt } from "@/lib/crypto";
import { embedBatch, toVectorLiteral } from "@/lib/embeddings";
import type { PickedFile } from "@/lib/drive";

const PREFIX = "enc1:";
const seal = (text: string) => PREFIX + encrypt(text);
const open = (text: string) =>
  text.startsWith(PREFIX) ? decrypt(text.slice(PREFIX.length)) : text;

/** Decrypt a file's name, and its text if that was loaded too. */
export function openDriveFile<
  T extends { name: string; snippet?: string | null; bodyText?: string | null },
>(file: T): T {
  return {
    ...file,
    name: open(file.name),
    ...(file.snippet ? { snippet: open(file.snippet) } : {}),
    ...(file.bodyText ? { bodyText: open(file.bodyText) } : {}),
  };
}

/** Save picked files and their search vectors. Text is encrypted before it is stored. */
export async function storeDriveFiles(
  userId: string,
  accountId: string,
  files: PickedFile[],
): Promise<number> {
  if (files.length === 0) return 0;
  const embeddings = await embedBatch(
    files.map((file) => [file.name, file.bodyText ?? ""].filter(Boolean).join("\n\n")),
  );

  for (const [i, file] of files.entries()) {
    const saved = await prisma.driveFile.upsert({
      where: { accountId_externalId: { accountId, externalId: file.externalId } },
      create: {
        userId,
        accountId,
        externalId: file.externalId,
        name: seal(file.name),
        mimeType: file.mimeType,
        snippet: file.snippet ? seal(file.snippet) : null,
        bodyText: file.bodyText ? seal(file.bodyText) : null,
        modifiedAt: file.modifiedAt,
      },
      update: {
        name: seal(file.name),
        mimeType: file.mimeType,
        snippet: file.snippet ? seal(file.snippet) : null,
        bodyText: file.bodyText ? seal(file.bodyText) : null,
        modifiedAt: file.modifiedAt,
      },
    });
    const vector = embeddings[i];
    if (vector) {
      await prisma.$executeRaw`
        UPDATE "DriveFile"
        SET embedding = ${toVectorLiteral(vector)}::vector
        WHERE id = ${saved.id} AND "userId" = ${userId}
      `;
    }
  }
  return files.length;
}
