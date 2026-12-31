import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decrypt, encrypt } from "@/lib/crypto";
import { embedBatch, toVectorLiteral } from "@/lib/embeddings";
import { safeText } from "@/lib/text";

export const MAX_FILES = 30;
/** Roughly 70 pages. Anything after this isn't saved. */
export const MAX_FILE_CHARS = 200_000;

const CHUNK_CHARS = 1500;
const CHUNK_OVERLAP = 200;
const PREFIX = "enc1:";
const seal = (text: string) => PREFIX + encrypt(text);
export const openText = (text: string) =>
  text.startsWith(PREFIX) ? decrypt(text.slice(PREFIX.length)) : text;

export interface SavedFile {
  externalId: string;
  name: string;
  mimeType: string;
  bodyText: string;
  modifiedAt: Date;
}

/** Decrypt a file's name, and its text if that was loaded too. */
export function openFile<
  T extends { name: string; snippet?: string | null; bodyText?: string | null },
>(file: T): T {
  return {
    ...file,
    name: openText(file.name),
    ...(file.snippet ? { snippet: openText(file.snippet) } : {}),
    ...(file.bodyText ? { bodyText: openText(file.bodyText) } : {}),
  };
}

/**
 * Split text into overlapping pieces, so that an answer on page six can be found
 * by itself. Pieces end at a line or sentence where there's one nearby.
 */
export function splitText(text: string): string[] {
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + CHUNK_CHARS, text.length);
    if (end < text.length) {
      const piece = text.slice(start, end);
      const stop = Math.max(piece.lastIndexOf("\n"), piece.lastIndexOf(". ") + 1);
      if (stop > CHUNK_CHARS / 2) end = start + stop;
    }
    const chunk = safeText(text.slice(start, end)).trim();
    if (chunk) chunks.push(chunk);
    if (end >= text.length) break;
    start = end - CHUNK_OVERLAP;
  }
  return chunks;
}

/** Save files with their searchable pieces. Text is encrypted before it is stored. */
export async function storeFiles(
  userId: string,
  accountId: string,
  files: SavedFile[],
): Promise<number> {
  for (const file of files) {
    const bodyText = safeText(file.bodyText, MAX_FILE_CHARS);
    const chunks = splitText(bodyText);
    const vectors = await embedBatch(chunks.map((chunk) => `${file.name}\n\n${chunk}`));
    const data = {
      name: seal(file.name),
      mimeType: file.mimeType,
      snippet: seal(safeText(bodyText, 240)),
      bodyText: seal(bodyText),
      modifiedAt: file.modifiedAt,
    };

    await prisma.$transaction(async (tx) => {
      const saved = await tx.driveFile.upsert({
        where: { accountId_externalId: { accountId, externalId: file.externalId } },
        create: { userId, accountId, externalId: file.externalId, ...data },
        update: data,
      });
      await tx.fileChunk.deleteMany({ where: { fileId: saved.id } });
      const rows = chunks.map(
        (chunk, i) =>
          Prisma.sql`(${randomUUID()}, ${saved.id}, ${i}, ${seal(chunk)}, ${toVectorLiteral(vectors[i])}::vector)`,
      );
      for (let i = 0; i < rows.length; i += 25) {
        await tx.$executeRaw`
          INSERT INTO "FileChunk" (id, "fileId", position, text, embedding)
          VALUES ${Prisma.join(rows.slice(i, i + 25))}
        `;
      }
    }, { timeout: 20_000 });
  }
  return files.length;
}
