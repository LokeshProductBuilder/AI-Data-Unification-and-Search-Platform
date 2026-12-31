import type { Prisma } from "@prisma/client";
import { inngest } from "@/inngest/client";
import { prisma } from "@/lib/prisma";
import { getValidAccessToken } from "@/lib/tokens";
import {
  GMAIL_MESSAGES_PER_MINUTE,
  gmailFetchMessages,
  gmailListRecent,
} from "@/lib/gmail";
import { outlookFetchRecent } from "@/lib/outlook";
import { storeEmails } from "@/lib/email-store";
import { calendarFetchEvents } from "@/lib/calendar";
import { replaceEvents } from "@/lib/calendar-store";

const MAX_EMAILS = 500;

// Re-fetch a small window before the last cursor to absorb clock skew. Upserts
// are keyed on (accountId, externalId), so any overlap is deduplicated.
const SYNC_OVERLAP_MS = 60_000;

const loadAccount = (id: string) =>
  prisma.connectedAccount.findUnique({ where: { id } });

/**
 * Sync a single mailbox, then embed and store the messages with their vectors.
 * Triggered when an account is connected or a re-sync is requested.
 *
 * The first sync for an account is a full backfill (up to 500 messages).
 * Afterwards we only fetch mail newer than `lastSyncedAt`, which keeps re-syncs
 * cheap in both API calls and embedding cost.
 *
 * Gmail limits how fast a mailbox can be read, so its messages are stored in
 * groups, newest first, with a pause in between. A sync that fails partway
 * keeps what it stored, and the next one carries on from there.
 *
 * The mailbox can be disconnected while this runs, which ends the sync quietly.
 *
 * Note: each step's return value is JSON-serialised by Inngest and visible in
 * its dashboard, so steps return ids and counts, never tokens or email text.
 */
export const syncMailbox = inngest.createFunction(
  {
    id: "sync-mailbox",
    name: "Sync mailbox",
    concurrency: { limit: 5 },
    // A second sync of the same mailbox would double the request rate.
    singleton: { key: "event.data.accountId", mode: "skip" },
    retries: 2,
  },
  { event: "mailbox/sync.requested" },
  async ({ event, step }) => {
    const { accountId } = event.data;

    const setAccount = (data: Prisma.ConnectedAccountUpdateManyMutationInput) =>
      prisma.connectedAccount.updateMany({ where: { id: accountId }, data });

    await step.run("mark-syncing", () =>
      setAccount({ syncStatus: "SYNCING", syncError: null }),
    );

    try {
      const plan = await step.run("list-new", async () => {
        // Capture the cursor before fetching so mail that arrives mid-sync is
        // still picked up on the next run.
        const cursor = new Date().toISOString();
        const account = await loadAccount(accountId);
        if (!account) return null;
        // Drive files are saved when the person picks them, not by a mailbox sync.
        if (account.provider === "DRIVE") {
          return { cursor: new Date().toISOString(), since: null, groups: [] };
        }

        const since = account.lastSyncedAt
          ? new Date(account.lastSyncedAt.getTime() - SYNC_OVERLAP_MS)
          : null;
        const base = { cursor, since: since?.toISOString() ?? null };
        if (account.provider !== "GMAIL") return { ...base, groups: null };

        const { accessToken, refreshToken } = await getValidAccessToken(account);
        const ids = await gmailListRecent(accessToken, refreshToken, MAX_EMAILS, since);
        const stored = await prisma.email.findMany({
          where: { accountId, externalId: { in: ids } },
          select: { externalId: true },
        });
        const have = new Set(stored.map((e) => e.externalId));
        const missing = ids.filter((id) => !have.has(id));

        const groups: string[][] = [];
        for (let i = 0; i < missing.length; i += GMAIL_MESSAGES_PER_MINUTE) {
          groups.push(missing.slice(i, i + GMAIL_MESSAGES_PER_MINUTE));
        }
        return { ...base, groups };
      });
      if (!plan) return { accountId, disconnected: true };

      let emailsStored = 0;
      // Outlook and Calendar have no per-item cost, so they're fetched in one go.
      const groups = plan.groups ?? [null];
      for (const [i, ids] of groups.entries()) {
        if (i > 0) await step.sleep(`wait-for-gmail-limit-${i}`, "65s");

        const stored = await step.run(`fetch-embed-store-${i}`, async () => {
          const account = await loadAccount(accountId);
          if (!account) return null;

          const { accessToken, refreshToken } = await getValidAccessToken(account);
          if (account.provider === "CALENDAR") {
            return replaceEvents(account.userId, account.id, await calendarFetchEvents(accessToken));
          }
          const emails = ids
            ? await gmailFetchMessages(accessToken, refreshToken, ids)
            : await outlookFetchRecent(
                accessToken,
                MAX_EMAILS,
                plan.since ? new Date(plan.since) : null,
              );
          return storeEmails(account.userId, account.id, account.provider, emails);
        });
        if (stored === null) return { accountId, disconnected: true };
        emailsStored += stored;
      }

      await step.run("mark-complete", () =>
        setAccount({ syncStatus: "COMPLETED", lastSyncedAt: new Date(plan.cursor) }),
      );

      return { accountId, emailsStored, incremental: plan.since !== null };
    } catch (err) {
      await step.run("mark-failed", () =>
        setAccount({
          syncStatus: "FAILED",
          syncError: err instanceof Error ? err.message : String(err),
        }),
      );
      throw err;
    }
  },
);

export const functions = [syncMailbox];
