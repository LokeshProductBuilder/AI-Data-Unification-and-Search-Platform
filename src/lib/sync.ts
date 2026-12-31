import { prisma } from "@/lib/prisma";
import { inngest } from "@/inngest/client";
import type { Provider } from "@prisma/client";

/**
 * Mark mailboxes as syncing and enqueue their sync jobs. If the jobs can't be
 * queued, nothing would ever move the mailboxes on from "Syncing", so they are
 * marked failed before the error is rethrown.
 */
export async function requestSync(
  accounts: { id: string; provider: Provider }[],
): Promise<void> {
  accounts = accounts.filter((account) => account.provider !== "DRIVE" && account.provider !== "UPLOAD");
  if (accounts.length === 0) return;
  const where = { id: { in: accounts.map((a) => a.id) } };
  await prisma.connectedAccount.updateMany({
    where,
    data: { syncStatus: "SYNCING", syncError: null },
  });

  try {
    await inngest.send(
      accounts.map((a) => ({
        name: "mailbox/sync.requested" as const,
        data: { accountId: a.id, provider: a.provider },
      })),
    );
  } catch (err) {
    await prisma.connectedAccount.updateMany({
      where,
      data: {
        syncStatus: "FAILED",
        syncError: "Couldn't start the sync. Press “Check for new mail” to try again.",
      },
    });
    throw err;
  }
}
