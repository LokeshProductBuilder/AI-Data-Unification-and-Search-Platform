import { google, type calendar_v3 } from "googleapis";
import type { OAuth2Client } from "google-auth-library";
import { redirectUri, serverEnv } from "@/lib/env";
import { htmlToText } from "@/lib/text";
import type { NormalizedEmail, OAuthTokens } from "@/types";

/** Read-only, and only calendars the person owns. */
export const CALENDAR_SCOPE = "https://www.googleapis.com/auth/calendar.events.owned.readonly";
const SCOPES = [CALENDAR_SCOPE, "openid", "email"];

const DAY_MS = 24 * 60 * 60_000;
const DAYS_BACK = 90;
const DAYS_AHEAD = 180;
export const MAX_EVENTS = 500;

function calendarOAuthClient(): OAuth2Client {
  return new google.auth.OAuth2(
    serverEnv.googleClientId(),
    serverEnv.googleClientSecret(),
    redirectUri.calendar(),
  );
}

export function calendarAuthUrl(state: string): string {
  return calendarOAuthClient().generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: SCOPES,
    state,
  });
}

export async function calendarExchangeCode(code: string): Promise<OAuthTokens> {
  const client = calendarOAuthClient();
  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);
  const profile = await google.oauth2({ version: "v2", auth: client }).userinfo.get();

  return {
    accessToken: tokens.access_token ?? "",
    refreshToken: tokens.refresh_token ?? null,
    expiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
    scope: tokens.scope ?? null,
    accountEmail: profile.data.email ?? "unknown",
  };
}

const format = (date: Date, timeZone: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { timeZone, ...options }).format(date);

/** When an event is, in words, so that both search and Claude can read it. */
function when(event: calendar_v3.Schema$Event, timeZone: string): string {
  const { start, end } = event;
  if (start?.date) {
    const first = new Date(`${start.date}T12:00:00Z`);
    // Google gives the day after an all-day event as its end.
    const last = new Date(new Date(`${end?.date ?? start.date}T12:00:00Z`).getTime() - DAY_MS);
    const from = format(first, "UTC", { dateStyle: "full" });
    return last > first
      ? `${from} to ${format(last, "UTC", { dateStyle: "full" })} (all day)`
      : `${from} (all day)`;
  }
  const from = new Date(start!.dateTime!);
  const to = new Date(end?.dateTime ?? start!.dateTime!);
  const day = format(from, timeZone, { dateStyle: "full" });
  const lastDay = format(to, timeZone, { dateStyle: "full" });
  const time = (date: Date) => format(date, timeZone, { timeStyle: "short" });
  return `${day}, ${time(from)} to ${lastDay === day ? "" : `${lastDay}, `}${time(to)} (${timeZone})`;
}

const REPLY: Record<string, string> = {
  accepted: "going",
  declined: "not going",
  tentative: "maybe",
  needsAction: "not answered yet",
};

/** Shape an event like an email, so it is encrypted, searched and cited the same way. */
export function normalizeEvent(
  event: calendar_v3.Schema$Event,
  timeZone: string,
): NormalizedEmail | null {
  const start = event.start?.dateTime ?? event.start?.date;
  if (!event.id || !start || event.status === "cancelled" || event.eventType === "workingLocation") {
    return null;
  }
  const people = (event.attendees ?? []).filter((person) => !person.resource);
  const me = people.find((person) => person.self);
  const others = people
    .filter((person) => !person.self)
    .map((person) => person.displayName ?? person.email)
    .filter(Boolean);
  const more = others.length > 20 ? ` and ${others.length - 20} more` : "";
  const time = when(event, timeZone);

  return {
    externalId: event.id,
    threadId: null,
    fromName: "Google Calendar",
    fromEmail: null,
    toEmails: [],
    subject: event.summary?.trim() || "(untitled event)",
    snippet: time,
    bodyText: [
      `When: ${time}`,
      event.location && `Where: ${event.location}`,
      others.length > 0 && `With: ${others.slice(0, 20).join(", ")}${more}`,
      me?.responseStatus && REPLY[me.responseStatus] && `Your reply: ${REPLY[me.responseStatus]}`,
      event.hangoutLink && `Video call: ${event.hangoutLink}`,
      event.description && `\n${htmlToText(event.description)}`,
    ]
      .filter(Boolean)
      .join("\n"),
    // Noon keeps an all-day event on its own date in most time zones.
    receivedAt: new Date(event.start?.dateTime ?? `${start}T12:00:00Z`),
    isRead: true,
    labels: [],
  };
}

/** The events on the person's main calendar, from 90 days ago to 180 days ahead. */
export async function calendarFetchEvents(
  accessToken: string,
  now = new Date(),
): Promise<NormalizedEmail[]> {
  const auth = calendarOAuthClient();
  auth.setCredentials({ access_token: accessToken });
  const calendar = google.calendar({ version: "v3", auth });

  const list = async (from: number, to: number, max: number) => {
    const events: NormalizedEmail[] = [];
    let pageToken: string | undefined;
    do {
      const { data } = await calendar.events.list({
        calendarId: "primary",
        singleEvents: true,
        orderBy: "startTime",
        timeMin: new Date(from).toISOString(),
        timeMax: new Date(to).toISOString(),
        maxResults: 250,
        pageToken,
      });
      for (const item of data.items ?? []) {
        const event = normalizeEvent(item, data.timeZone ?? "UTC");
        if (event) events.push(event);
      }
      pageToken = data.nextPageToken ?? undefined;
    } while (pageToken && events.length < max);
    return events;
  };

  // What's coming up matters most, so a busy past can't use up the limit.
  const today = now.getTime() - DAY_MS;
  const ahead = (await list(today, now.getTime() + DAYS_AHEAD * DAY_MS, MAX_EVENTS)).slice(0, MAX_EVENTS);
  const back = (await list(now.getTime() - DAYS_BACK * DAY_MS, today, Infinity)).slice(
    -Math.max(MAX_EVENTS - ahead.length, 1),
  );
  const unique = new Map([...back, ...ahead].map((event) => [event.externalId, event]));
  return [...unique.values()].slice(-MAX_EVENTS);
}
