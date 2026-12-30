import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const list = vi.fn();
const get = vi.fn();
vi.mock("googleapis", () => ({
  google: {
    auth: { OAuth2: class { setCredentials() {} } },
    gmail: () => ({ users: { messages: { list, get } } }),
  },
}));

import { gmailFetchMessages, gmailListRecent } from "@/lib/gmail";

const apiError = (status: number, reason?: string) =>
  Object.assign(new Error(`HTTP ${status}`), {
    response: { status, data: { error: { errors: reason ? [{ reason }] : [] } } },
  });
const message = (id: string) => ({ data: { id, internalDate: "1767225600000" } });

/** Serve messages a/b/c, failing `b` with the given errors first. */
function failB(...errors: Error[]) {
  get.mockImplementation(async ({ id }: { id: string }) => {
    const err = id === "b" ? errors.shift() : undefined;
    if (err) throw err;
    return message(id);
  });
}

describe("gmailFetchMessages", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("GOOGLE_CLIENT_ID", "id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret");
    get.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it.each([
    ["429", apiError(429)],
    ["503", apiError(503)],
    ["403 rate limit", apiError(403, "rateLimitExceeded")],
  ])("retries a message that hits a %s", async (_name, err) => {
    failB(err);
    const result = gmailFetchMessages("token", null, ["a", "b", "c"]);
    await vi.runAllTimersAsync();
    expect((await result).map((e) => e.externalId)).toEqual(["a", "b", "c"]);
  });

  it("throws rather than dropping a message it cannot fetch", async () => {
    failB(apiError(403, "domainPolicy"));
    await expect(gmailFetchMessages("token", null, ["a", "b", "c"])).rejects.toThrow("HTTP 403");
  });

  it("skips a message deleted since it was listed", async () => {
    failB(apiError(404));
    const emails = await gmailFetchMessages("token", null, ["a", "b", "c"]);
    expect(emails.map((e) => e.externalId)).toEqual(["a", "c"]);
  });

  describe("message text", () => {
    const b64 = (text: string) => ({ data: Buffer.from(text).toString("base64url") });
    async function fetchWith(data: object) {
      get.mockResolvedValue({ data: { ...message("a").data, ...data } });
      return (await gmailFetchMessages("token", null, ["a"]))[0];
    }
    const plain = { mimeType: "text/plain", body: b64("Hi <sam@x.com>,\n\nSee you") };
    const html = { mimeType: "text/html", body: b64("<p>It&#39;s on</p>") };

    it("keeps line breaks and angle brackets in plain text", async () => {
      const payload = { mimeType: "multipart/alternative", parts: [plain, html] };
      expect((await fetchWith({ payload })).bodyText).toBe("Hi <sam@x.com>,\n\nSee you");
    });

    it("falls back to HTML, past an attachment with no inline content", async () => {
      const attachment = { mimeType: "text/plain", filename: "a.txt", body: { attachmentId: "x" } };
      const payload = {
        mimeType: "multipart/mixed",
        parts: [{ mimeType: "multipart/alternative", parts: [html] }, attachment],
      };
      expect((await fetchWith({ payload })).bodyText).toBe("It's on");
    });

    it("decodes entities in the snippet", async () => {
      expect((await fetchWith({ snippet: "It&#39;s Q&amp;A" })).snippet).toBe("It's Q&A");
    });

    it("ignores the comma inside a quoted recipient name", async () => {
      const headers = [{ name: "To", value: '"Doe, Jane" <jane@x.com>, sam@x.com' }];
      expect((await fetchWith({ payload: { headers } })).toEmails).toEqual([
        "jane@x.com",
        "sam@x.com",
      ]);
    });
  });
});

describe("gmailListRecent", () => {
  beforeEach(() => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret");
  });
  afterEach(() => void vi.unstubAllEnvs());

  it("follows pages in order and stops at the maximum", async () => {
    list
      .mockReset()
      .mockResolvedValueOnce({ data: { messages: [{ id: "a" }, { id: "b" }], nextPageToken: "2" } })
      .mockResolvedValueOnce({ data: { messages: [{ id: "c" }], nextPageToken: "3" } });
    expect(await gmailListRecent("token", null, 3)).toEqual(["a", "b", "c"]);
    expect(list.mock.calls[1][0]).toMatchObject({ pageToken: "2", maxResults: 1 });
  });
});
