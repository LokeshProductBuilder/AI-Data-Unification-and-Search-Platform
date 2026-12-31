import { type Provider } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { embedBatch, toVectorLiteral } from "@/lib/embeddings";
import { sealEmail } from "@/lib/email-crypto";
import { safeText } from "@/lib/text";
import type { NormalizedEmail } from "@/types";

const MAX_BODY_CHARS = 20_000;

function storable(email: NormalizedEmail): NormalizedEmail {
  const clean = (text: string | null, max?: number) =>
    text === null ? null : safeText(text, max) || null;
  return {
    ...email,
    fromName: clean(email.fromName),
    fromEmail: clean(email.fromEmail),
    toEmails: email.toEmails.map((to) => safeText(to)),
    subject: clean(email.subject),
    snippet: clean(email.snippet),
    bodyText: clean(email.bodyText, MAX_BODY_CHARS),
    labels: email.labels.map((label) => safeText(label)),
  };
}

/** The text we embed for each email: subject + body. */
function embeddingInput(email: NormalizedEmail): string {
  return [email.subject, email.bodyText ?? email.snippet ?? ""]
    .filter(Boolean)
    .join("\n\n");
}

/**
 * Persist a batch of normalised emails and their embeddings. The text is
 * encrypted here, after embedding, so the database never holds it in the clear.
 *
 * Prisma can't write the `Unsupported("vector")` column directly, so we upsert
 * the scalar fields with the client and then set the embedding via raw SQL.
 * Returns the number of rows written.
 */
export async function storeEmails(
  userId: string,
  accountId: string,
  provider: Provider,
  fetched: NormalizedEmail[],
): Promise<number> {
  if (fetched.length === 0) return 0;
  const emails = fetched.map(storable);

  const embeddings = await embedBatch(emails.map(embeddingInput));

  let written = 0;
  const CHUNK = 25;
  for (let i = 0; i < emails.length; i += CHUNK) {
    const slice = emails.slice(i, i + CHUNK).map(sealEmail);
    const sliceEmbeddings = embeddings.slice(i, i + CHUNK);

    await prisma.$transaction(
      slice.flatMap((email, j) => {
        const literal = toVectorLiteral(sliceEmbeddings[j]);
        return [
          prisma.email.upsert({
            where: {
              accountId_externalId: {
                accountId,
                externalId: email.externalId,
              },
            },
            create: {
              userId,
              accountId,
              provider,
              externalId: email.externalId,
              threadId: email.threadId,
              fromName: email.fromName,
              fromEmail: email.fromEmail,
              toEmails: email.toEmails,
              subject: email.subject,
              snippet: email.snippet,
              bodyText: email.bodyText,
              receivedAt: email.receivedAt,
              isRead: email.isRead,
              labels: email.labels,
            },
            update: {
              // An email's date never changes, but a calendar event can move.
              receivedAt: email.receivedAt,
              subject: email.subject,
              snippet: email.snippet,
              bodyText: email.bodyText,
              isRead: email.isRead,
              labels: email.labels,
            },
          }),
          // Set the vector column by external id (unique within the account).
          prisma.$executeRaw`
            UPDATE "Email"
            SET embedding = ${literal}::vector
            WHERE "accountId" = ${accountId}
              AND "externalId" = ${email.externalId}
          `,
        ];
      }),
    );

    written += slice.length;
  }

  return written;
}
