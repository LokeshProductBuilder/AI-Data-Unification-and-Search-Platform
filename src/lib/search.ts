import { prisma } from "@/lib/prisma";
import { embedText, toVectorLiteral } from "@/lib/embeddings";
import { openEmail } from "@/lib/email-crypto";
import { openDriveFile } from "@/lib/drive-store";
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

/**
 * Embed the query and run a pgvector cosine-similarity search over the user's
 * emails, returning the top `limit` matches (default 20).
 */
export async function semanticSearch(
  userId: string,
  query: string,
  limit = 20,
): Promise<RetrievedEmail[]> {
  const vector = await embedText(query);
  const literal = toVectorLiteral(vector);

  // <=> is cosine distance; similarity = 1 - distance.
  const rows = await prisma.$queryRaw<RetrievedEmail[]>`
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
      AND embedding IS NOT NULL
    ORDER BY embedding <=> ${literal}::vector
    LIMIT ${limit}
  `;

  return rows.map(openEmail);
}

interface RetrievedFile {
  id: string;
  name: string;
  snippet: string | null;
  bodyText: string | null;
  modifiedAt: Date;
  similarity: number;
}

/**
 * Search emails and picked Drive files together, and keep the closest matches.
 */
export async function semanticSearchSources(
  userId: string,
  query: string,
  limit = 20,
): Promise<RetrievedEmail[]> {
  const vector = await embedText(query);
  const literal = toVectorLiteral(vector);

  const [emails, files] = await Promise.all([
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
        AND embedding IS NOT NULL
      ORDER BY embedding <=> ${literal}::vector
      LIMIT ${limit}
    `,
    prisma.$queryRaw<RetrievedFile[]>`
      SELECT
        id,
        name,
        snippet,
        "bodyText",
        "modifiedAt",
        1 - (embedding <=> ${literal}::vector) AS similarity
      FROM "DriveFile"
      WHERE "userId" = ${userId}
        AND embedding IS NOT NULL
      ORDER BY embedding <=> ${literal}::vector
      LIMIT ${limit}
    `,
  ]);

  const fromFiles: RetrievedEmail[] = files.map((file) => {
    const open = openDriveFile(file);
    return {
      id: open.id,
      provider: "DRIVE",
      fromName: "Google Drive",
      fromEmail: null,
      subject: open.name,
      snippet: open.snippet,
      bodyText: open.bodyText,
      receivedAt: open.modifiedAt,
      similarity: Number(open.similarity),
    };
  });

  return [...emails.map(openEmail), ...fromFiles]
    .sort((a, b) => Number(b.similarity) - Number(a.similarity))
    .slice(0, limit);
}
