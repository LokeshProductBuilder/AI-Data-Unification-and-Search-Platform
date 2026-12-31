import { prisma } from "@/lib/prisma";
import { embedText, toVectorLiteral } from "@/lib/embeddings";
import { openEmail } from "@/lib/email-crypto";
import { openFile, openText } from "@/lib/file-store";
import type { Provider } from "@prisma/client";

export interface RetrievedEmail {
  id: string;
  provider: Provider;
  fromName: string | null;
  fromEmail: string | null;
  subject: string | null;
  snippet: string | null;
  bodyText: string | null;
  receivedAt: Date;
  similarity: number;
}

interface FileMatch {
  id: string;
  provider: Provider;
  name: string;
  modifiedAt: Date;
  position: number | null;
  text: string | null;
  similarity: number;
}

/** Where a file came from, shown where an email shows its sender. */
export const FILE_SOURCE: Partial<Record<Provider, string>> = {
  DRIVE: "Google Drive",
  UPLOAD: "Uploaded file",
};

const CHUNKS_PER_FILE = 4;

/** Put the matching pieces of each file together, in the order they appear in it. */
function groupByFile(matches: FileMatch[]): RetrievedEmail[] {
  const files = new Map<string, FileMatch[]>();
  for (const match of matches) {
    const pieces = files.get(match.id) ?? [];
    if (pieces.length < CHUNKS_PER_FILE) files.set(match.id, [...pieces, match]);
  }
  return [...files.values()].map((pieces) => {
    const [best] = pieces;
    const text = [...pieces]
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map((piece) => openText(piece.text ?? ""))
      .join("\n[…]\n");
    return {
      id: best.id,
      provider: best.provider,
      fromName: FILE_SOURCE[best.provider] ?? "File",
      fromEmail: null,
      subject: openFile(best).name,
      snippet: null,
      bodyText: text,
      receivedAt: best.modifiedAt,
      similarity: Number(best.similarity),
    };
  });
}

/**
 * Embed the query, find the closest emails, events and files by pgvector
 * cosine distance (<=>), and return the best `limit` of all.
 */
export async function semanticSearch(
  userId: string,
  query: string,
  limit = 20,
): Promise<RetrievedEmail[]> {
  const vector = await embedText(query);
  const literal = toVectorLiteral(vector);

  const [emails, events, files] = await Promise.all([
    prisma.$queryRaw<RetrievedEmail[]>`
      SELECT
        id,
        provider,
        "fromName",
        "fromEmail",
        subject,
        snippet,
        "bodyText",
        "receivedAt",
        1 - (embedding <=> ${literal}::vector) AS similarity
      FROM "Email"
      WHERE "userId" = ${userId}
        AND provider <> 'CALENDAR'
        AND embedding IS NOT NULL
      ORDER BY embedding <=> ${literal}::vector
      LIMIT ${limit}
    `,
    prisma.$queryRaw<RetrievedEmail[]>`
      SELECT
        id,
        provider,
        "fromName",
        "fromEmail",
        subject,
        snippet,
        "bodyText",
        "receivedAt",
        1 - (embedding <=> ${literal}::vector) AS similarity
      FROM "Email"
      WHERE "userId" = ${userId}
        AND provider = 'CALENDAR'
        AND embedding IS NOT NULL
      ORDER BY embedding <=> ${literal}::vector
      LIMIT ${limit}
    `,
    prisma.$queryRaw<FileMatch[]>`
      SELECT f.id, a.provider, f.name, f."modifiedAt", c.position, c.text,
        1 - (c.embedding <=> ${literal}::vector) AS similarity
      FROM "FileChunk" c
      JOIN "DriveFile" f ON f.id = c."fileId"
      JOIN "ConnectedAccount" a ON a.id = f."accountId"
      WHERE f."userId" = ${userId}
      UNION ALL
      SELECT f.id, a.provider, f.name, f."modifiedAt", NULL, f."bodyText",
        1 - (f.embedding <=> ${literal}::vector)
      FROM "DriveFile" f
      JOIN "ConnectedAccount" a ON a.id = f."accountId"
      WHERE f."userId" = ${userId}
        AND f.embedding IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM "FileChunk" c WHERE c."fileId" = f.id)
      ORDER BY similarity DESC
      LIMIT ${limit}
    `,
  ]);

  // A weekly meeting is dozens of near-identical events, which would push
  // everything else out. Keep the closest one of each.
  const titles = new Set<string | null>();
  const fromCalendar = events.map(openEmail).filter((event) => {
    if (titles.has(event.subject)) return false;
    titles.add(event.subject);
    return true;
  });

  return [...emails.map(openEmail), ...fromCalendar, ...groupByFile(files)]
    .sort((a, b) => Number(b.similarity) - Number(a.similarity))
    .slice(0, limit);
}
