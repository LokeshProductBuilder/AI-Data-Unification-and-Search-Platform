import { describe, it, expect, vi, beforeEach } from "vitest";

const account = { id: "acc", userId: "u", provider: "GMAIL", lastSyncedAt: null };
const findUnique = vi.fn();
const updateMany = vi.fn();
const findMany = vi.fn();
const gmailListRecent = vi.fn();
const gmailFetchMessages = vi.fn();
const outlookFetchRecent = vi.fn();
const storeEmails = vi.fn();
const calendarFetchEvents = vi.fn();
const replaceEvents = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: { connectedAccount: { findUnique, updateMany }, email: { findMany } },
}));
vi.mock("@/lib/tokens", () => ({
  getValidAccessToken: async () => ({ accessToken: "t", refreshToken: null }),
}));
vi.mock("@/lib/gmail", () => ({
  GMAIL_MESSAGES_PER_MINUTE: 2,
  gmailListRecent,
  gmailFetchMessages,
}));
vi.mock("@/lib/outlook", () => ({ outlookFetchRecent }));
vi.mock("@/lib/email-store", () => ({ storeEmails }));
vi.mock("@/lib/calendar", () => ({ calendarFetchEvents }));
vi.mock("@/lib/calendar-store", () => ({ replaceEvents }));
vi.mock("@/inngest/client", () => ({
  inngest: { createFunction: (_c: unknown, _t: unknown, handler: unknown) => handler },
}));

const { syncMailbox } = await import("@/inngest/functions");
const sleep = vi.fn();
const run = () =>
  (syncMailbox as unknown as (ctx: object) => Promise<unknown>)({
    event: { data: { accountId: "acc", provider: "GMAIL" } },
    step: { run: (_id: string, fn: () => unknown) => fn(), sleep },
  });
const statuses = () => updateMany.mock.calls.map(([q]) => q.data.syncStatus);

describe("syncMailbox", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    findUnique.mockResolvedValue(account);
    findMany.mockResolvedValue([]);
    gmailListRecent.mockResolvedValue(["a", "b", "c", "d", "e"]);
    gmailFetchMessages.mockImplementation(async (_t, _r, ids: string[]) => ids);
    storeEmails.mockImplementation(async (_u, _a, _p, emails: string[]) => emails.length);
  });

  it("stores Gmail in groups, waiting between them", async () => {
    expect(await run()).toMatchObject({ emailsStored: 5, incremental: false });
    expect(gmailFetchMessages.mock.calls.map((c) => c[2])).toEqual([["a", "b"], ["c", "d"], ["e"]]);
    expect(sleep.mock.calls.map((c) => c[1])).toEqual(["65s", "65s"]);
    expect(statuses()).toEqual(["SYNCING", "COMPLETED"]);
  });

  it("skips emails an earlier attempt already stored", async () => {
    findMany.mockResolvedValue([{ externalId: "a" }, { externalId: "b" }, { externalId: "c" }]);
    await run();
    expect(gmailFetchMessages.mock.calls.map((c) => c[2])).toEqual([["d", "e"]]);
    expect(sleep).not.toHaveBeenCalled();
  });

  it("finishes when there is nothing new", async () => {
    gmailListRecent.mockResolvedValue([]);
    expect(await run()).toMatchObject({ emailsStored: 0 });
    expect(statuses()).toEqual(["SYNCING", "COMPLETED"]);
  });

  it("stops quietly if the mailbox is disconnected partway", async () => {
    findUnique.mockResolvedValueOnce(account).mockResolvedValueOnce(account).mockResolvedValue(null);
    expect(await run()).toEqual({ accountId: "acc", disconnected: true });
    expect(gmailFetchMessages).toHaveBeenCalledTimes(1);
    expect(statuses()).toEqual(["SYNCING"]);
  });

  it("marks the mailbox failed, with the reason", async () => {
    gmailFetchMessages.mockRejectedValue(new Error("Google said no"));
    await expect(run()).rejects.toThrow("Google said no");
    expect(updateMany.mock.lastCall?.[0].data).toEqual({
      syncStatus: "FAILED",
      syncError: "Google said no",
    });
  });

  it("replaces the saved events of a calendar", async () => {
    findUnique.mockResolvedValue({ ...account, provider: "CALENDAR" });
    calendarFetchEvents.mockResolvedValue(["event"]);
    replaceEvents.mockResolvedValue(1);
    expect(await run()).toMatchObject({ emailsStored: 1 });
    expect(replaceEvents).toHaveBeenCalledWith("u", "acc", ["event"]);
    expect(gmailListRecent).not.toHaveBeenCalled();
    expect(outlookFetchRecent).not.toHaveBeenCalled();
  });

  it("fetches Outlook in one go", async () => {
    findUnique.mockResolvedValue({ ...account, provider: "OUTLOOK" });
    outlookFetchRecent.mockResolvedValue(["x"]);
    expect(await run()).toMatchObject({ emailsStored: 1 });
    expect(outlookFetchRecent).toHaveBeenCalledWith("t", 500, null);
    expect(gmailListRecent).not.toHaveBeenCalled();
  });
});
