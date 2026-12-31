import { google, gmail_v1 } from "googleapis";
import { OAuth2Client } from "google-auth-library";
import { serverEnv, redirectUri } from "@/lib/env";
import { isTransientStatus, withRetry } from "@/lib/retry";
import { decodeEntities, htmlToText } from "@/lib/text";
import type { NormalizedEmail, OAuthTokens } from "@/types";

const GMAIL_READ = "https://www.googleapis.com/auth/gmail.readonly";
const GMAIL_SCOPES = [
  GMAIL_READ,
  "openid",
  "email",
];

export function gmailOAuthClient(): OAuth2Client {
  return new google.auth.OAuth2(
    serverEnv.googleClientId(),
    serverEnv.googleClientSecret(),
    redirectUri.gmail(),
  );
}

/** Build the Google consent URL. `state` is an opaque CSRF token. */
export function gmailAuthUrl(state: string): string {
  return gmailOAuthClient().generateAuthUrl({
    access_type: "offline",
    prompt: "consent", // force a refresh token every time
    scope: GMAIL_SCOPES,
    state,
    include_granted_scopes: true,
  });
}

/** Google lets people continue with the Gmail box unticked. */
export class GmailNotAllowedError extends Error {}

/** Exchange an authorization code for tokens + the mailbox address. */
export async function gmailExchangeCode(code: string): Promise<OAuthTokens> {
  const client = gmailOAuthClient();
  const { tokens } = await client.getToken(code);
  if (tokens.scope && !tokens.scope.includes(GMAIL_READ)) {
    throw new GmailNotAllowedError("Gmail access was not given");
  }
  client.setCredentials(tokens);

  const gmail = google.gmail({ version: "v1", auth: client });
  const profile = await gmail.users.getProfile({ userId: "me" });

  return {
    accessToken: tokens.access_token ?? "",
    refreshToken: tokens.refresh_token ?? null,
    expiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
    scope: tokens.scope ?? GMAIL_SCOPES.join(" "),
    accountEmail: profile.data.emailAddress ?? "unknown",
  };
}

/** An authenticated Gmail client for a stored account. */
function gmailClientFor(accessToken: string, refreshToken: string | null) {
  const client = gmailOAuthClient();
  client.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken ?? undefined,
  });
  return google.gmail({ version: "v1", auth: client });
}

/** Refresh an access token; returns the new token + expiry. */
export async function gmailRefresh(
  refreshToken: string,
): Promise<{ accessToken: string; expiresAt: Date | null }> {
  const client = gmailOAuthClient();
  client.setCredentials({ refresh_token: refreshToken });
  const { credentials } = await client.refreshAccessToken();
  return {
    accessToken: credentials.access_token ?? "",
    expiresAt: credentials.expiry_date
      ? new Date(credentials.expiry_date)
      : null,
  };
}

/** End Unify's access at Google. Revoking either token ends the whole grant. */
export async function gmailRevoke(token: string): Promise<void> {
  await gmailOAuthClient().revokeToken(token);
}

function header(
  headers: gmail_v1.Schema$MessagePartHeader[] | undefined,
  name: string,
): string | undefined {
  return headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase())
    ?.value ?? undefined;
}

/** Parse "Display Name <addr@x.com>" into its parts. */
function parseAddress(raw?: string): { name: string | null; email: string | null } {
  if (!raw) return { name: null, email: null };
  const match = raw.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>\s*$/);
  if (match) {
    return { name: match[1].trim() || null, email: match[2].trim() };
  }
  return { name: null, email: raw.trim() };
}

/** Decode the first part of the given type that has inline content. */
function findBody(
  part: gmail_v1.Schema$MessagePart | undefined,
  mimeType: string,
): string | null {
  if (!part) return null;
  if (part.mimeType === mimeType && part.body?.data) {
    return Buffer.from(part.body.data, "base64url").toString("utf8");
  }
  for (const child of part.parts ?? []) {
    const body = findBody(child, mimeType);
    if (body) return body;
  }
  return null;
}

function bodyToText(payload: gmail_v1.Schema$MessagePart | undefined): string {
  const plain = findBody(payload, "text/plain")?.trim();
  return plain || htmlToText(findBody(payload, "text/html") ?? "");
}

/**
 * Build the Gmail search query. When `since` is given we limit the results to
 * messages received after it (Gmail's `after:` takes a Unix timestamp), which
 * is what makes incremental syncs cheap.
 */
export function gmailSearchQuery(since?: Date | null): string {
  const base = "in:inbox OR in:sent";
  if (!since) return base;
  const afterSeconds = Math.floor(since.getTime() / 1000);
  return `(${base}) after:${afterSeconds}`;
}

interface GoogleApiError {
  response?: {
    status?: number;
    data?: { error?: { errors?: { reason?: string }[] } };
  };
}

function googleStatus(err: unknown): number | undefined {
  return (err as GoogleApiError | null)?.response?.status;
}

/** Gmail reports rate limits as 403s as well as 429s. */
function isRetryableGoogleError(err: unknown): boolean {
  if (isTransientStatus(googleStatus(err))) return true;
  const errors = (err as GoogleApiError | null)?.response?.data?.error?.errors;
  return (errors ?? []).some(
    (e) =>
      e.reason === "rateLimitExceeded" || e.reason === "userRateLimitExceeded",
  );
}

/**
 * Fetch one message. Returns null only if it was deleted after we listed it;
 * any other failure throws, so the sync fails and is retried instead of moving
 * its cursor past a message we never stored.
 */
async function fetchMessage(
  gmail: gmail_v1.Gmail,
  id: string,
): Promise<gmail_v1.Schema$Message | null> {
  try {
    const res = await withRetry(
      () =>
        gmail.users.messages.get(
          { userId: "me", id, format: "full" },
          { retry: false },
        ),
      { isRetryable: isRetryableGoogleError },
    );
    return res.data;
  } catch (err) {
    if (googleStatus(err) === 404) return null;
    throw err;
  }
}

/**
 * Google allows 6,000 quota units per person per minute, and reading a full
 * message costs 60. Fetch at most this many messages a minute, which leaves
 * some room for listing and retries.
 */
export const GMAIL_MESSAGES_PER_MINUTE = 90;

/**
 * List the ids of up to `max` of the most recent messages, newest first.
 * Pass `since` to list only messages newer than a previous sync.
 */
export async function gmailListRecent(
  accessToken: string,
  refreshToken: string | null,
  max = 500,
  since?: Date | null,
): Promise<string[]> {
  const gmail = gmailClientFor(accessToken, refreshToken);
  const q = gmailSearchQuery(since);

  const ids: string[] = [];
  let pageToken: string | undefined;
  while (ids.length < max) {
    const res = await withRetry(
      () =>
        gmail.users.messages.list(
          {
            userId: "me",
            maxResults: Math.min(100, max - ids.length),
            pageToken,
            q,
          },
          { retry: false },
        ),
      { isRetryable: isRetryableGoogleError },
    );
    for (const m of res.data.messages ?? []) {
      if (m.id) ids.push(m.id);
    }
    pageToken = res.data.nextPageToken ?? undefined;
    if (!pageToken) break;
  }
  return ids;
}

/**
 * Fetch messages by id, fully normalised. Gmail has no bulk get, so we
 * parallelise in chunks. Callers keep to GMAIL_MESSAGES_PER_MINUTE.
 */
export async function gmailFetchMessages(
  accessToken: string,
  refreshToken: string | null,
  ids: string[],
): Promise<NormalizedEmail[]> {
  const gmail = gmailClientFor(accessToken, refreshToken);
  const out: NormalizedEmail[] = [];
  const CHUNK = 20;
  for (let i = 0; i < ids.length; i += CHUNK) {
    const chunk = ids.slice(i, i + CHUNK);
    const msgs = await Promise.all(chunk.map((id) => fetchMessage(gmail, id)));
    for (const msg of msgs) {
      if (!msg?.id) continue;
      const headers = msg.payload?.headers;
      const from = parseAddress(header(headers, "From"));
      const to = (header(headers, "To") ?? "")
        .split(",")
        .map((s) => parseAddress(s).email)
        .filter((e): e is string => Boolean(e?.includes("@")));
      const dateMs = msg.internalDate ? Number(msg.internalDate) : Date.now();
      const bodyText = bodyToText(msg.payload);

      out.push({
        externalId: msg.id,
        threadId: msg.threadId ?? null,
        fromName: from.name,
        fromEmail: from.email,
        toEmails: to,
        subject: header(headers, "Subject") ?? null,
        snippet: msg.snippet ? decodeEntities(msg.snippet) : null,
        bodyText: bodyText || null,
        receivedAt: new Date(dateMs),
        isRead: !(msg.labelIds ?? []).includes("UNREAD"),
        labels: msg.labelIds ?? [],
      });
    }
  }

  return out;
}
