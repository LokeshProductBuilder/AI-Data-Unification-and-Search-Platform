import { prisma } from "@/lib/prisma";
import { decrypt, encrypt } from "@/lib/crypto";
import { gmailRevoke } from "@/lib/gmail";
import { requestSync } from "@/lib/sync";
import type { ConnectedAccount, Provider } from "@prisma/client";
import type { OAuthTokens } from "@/types";

/**
 * Persist (or refresh) a connected mailbox with its tokens encrypted at rest,
 * then enqueue a sync job. Returns the account id.
 */
export async function saveConnectedAccount(
  userId: string,
  provider: Provider,
  tokens: OAuthTokens,
): Promise<string> {
  const account = await prisma.connectedAccount.upsert({
    where: {
      userId_provider_accountEmail: {
        userId,
        provider,
        accountEmail: tokens.accountEmail,
      },
    },
    create: {
      userId,
      provider,
      accountEmail: tokens.accountEmail,
      accessToken: encrypt(tokens.accessToken),
      refreshToken: tokens.refreshToken ? encrypt(tokens.refreshToken) : null,
      expiresAt: tokens.expiresAt,
      scope: tokens.scope,
    },
    update: {
      accessToken: encrypt(tokens.accessToken),
      // Keep the existing refresh token if the provider didn't return a new one.
      ...(tokens.refreshToken
        ? { refreshToken: encrypt(tokens.refreshToken) }
        : {}),
      expiresAt: tokens.expiresAt,
      scope: tokens.scope,
    },
  });

  // Drive has no mailbox to sync. The person picks files after connecting.
  if (provider === "DRIVE") {
    await prisma.connectedAccount.update({
      where: { id: account.id },
      data: { syncStatus: "COMPLETED", syncError: null },
    });
    return account.id;
  }

  // The mailbox is connected either way, and its status shows a failed sync.
  try {
    await requestSync([account]);
  } catch (e) {
    console.error("Could not queue the first sync:", e);
  }

  return account.id;
}

/**
 * Ask the provider to end Unify's access. Returns whether it did: Microsoft has
 * no way for an app to do this, so there the person has to remove it themselves.
 */
export async function endProviderAccess(
  account: Pick<ConnectedAccount, "provider" | "accessToken" | "refreshToken"> & {
    userId?: string;
  },
): Promise<boolean> {
  if (account.provider !== "GMAIL" && account.provider !== "DRIVE") return false;
  // Revoking ends every Google permission for this app, including the other
  // Google connection. Keep access while Gmail or Drive is still connected.
  if (account.userId) {
    const stillConnected = await prisma.connectedAccount.count({
      where: { userId: account.userId, provider: { in: ["GMAIL", "DRIVE"] } },
    });
    if (stillConnected > 0) return true;
  }
  try {
    await gmailRevoke(decrypt(account.refreshToken ?? account.accessToken));
    return true;
  } catch (e) {
    // Not the error itself: Google's includes the request, which has the token.
    console.error("Could not end Gmail access:", (e as { status?: number }).status);
    return false;
  }
}
