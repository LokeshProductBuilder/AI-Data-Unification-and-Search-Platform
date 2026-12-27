import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  outlookAuthUrl,
  outlookFetchRecent,
  outlookMessagesPath,
  outlookRefresh,
} from "@/lib/outlook";

const SELECT = "id,subject,receivedDateTime";

describe("outlookMessagesPath", () => {
  it("builds a recent-messages query with no cursor (full sync)", () => {
    const path = outlookMessagesPath(SELECT);
    expect(path).toContain("/me/messages?");
    expect(path).toContain("$top=50");
    expect(path).toContain("$orderby=receivedDateTime desc");
    expect(path).toContain(`$select=${SELECT}`);
    expect(path).not.toContain("$filter");
  });

  it("adds a receivedDateTime filter for an incremental sync", () => {
    const since = new Date("2026-01-01T00:00:00.000Z");
    const path = outlookMessagesPath(SELECT, since);
    expect(path).toContain(
      "$filter=receivedDateTime gt 2026-01-01T00:00:00.000Z",
    );
  });

  it("omits the filter when since is null", () => {
    expect(outlookMessagesPath(SELECT, null)).not.toContain("$filter");
  });
});

describe("Outlook permissions", () => {
  beforeEach(() => {
    vi.stubEnv("MICROSOFT_CLIENT_ID", "id");
    vi.stubEnv("MICROSOFT_CLIENT_SECRET", "secret");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("asks for User.Read on connect, which the /me lookup needs", () => {
    const scope = new URL(outlookAuthUrl("state")).searchParams.get("scope");
    expect(scope).toContain("https://graph.microsoft.com/User.Read");
    expect(scope).toContain("https://graph.microsoft.com/Mail.Read");
  });

  it("does not ask for User.Read when refreshing a token", async () => {
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
      Response.json({ access_token: "AT", expires_in: 3600 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    await outlookRefresh("RT");
    const scope = (fetchMock.mock.calls[0][1].body as URLSearchParams).get("scope");
    expect(scope).toContain("https://graph.microsoft.com/Mail.Read");
    expect(scope).not.toContain("User.Read");
  });
});

describe("outlookFetchRecent", () => {
  const PAGE_2 = "https://graph.microsoft.com/v1.0/me/messages?$skip=1";
  let page2Failures: Response[];

  beforeEach(() => {
    vi.useFakeTimers();
    page2Failures = [];
    vi.stubGlobal("fetch", async (url: string) => {
      if (url !== PAGE_2) {
        return Response.json({ value: [{ id: "a" }], "@odata.nextLink": PAGE_2 });
      }
      return page2Failures.shift() ?? Response.json({ value: [{ id: "b" }] });
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("retries a throttled page and keeps every message", async () => {
    page2Failures = [
      new Response("slow down", { status: 429, headers: { "Retry-After": "5" } }),
    ];
    const result = outlookFetchRecent("token");
    await vi.runAllTimersAsync();
    expect((await result).map((e) => e.externalId)).toEqual(["a", "b"]);
  });

  it("throws rather than returning a partial mailbox", async () => {
    page2Failures = [new Response("nope", { status: 403 })];
    await expect(outlookFetchRecent("token")).rejects.toThrow(
      "Graph request failed (403)",
    );
  });
});
