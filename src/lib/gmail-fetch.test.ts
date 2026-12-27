import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const list = vi.fn();
const get = vi.fn();
vi.mock("googleapis", () => ({
  google: {
    auth: { OAuth2: class { setCredentials() {} } },
    gmail: () => ({ users: { messages: { list, get } } }),
  },
}));

import { gmailFetchRecent } from "@/lib/gmail";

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

describe("gmailFetchRecent", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("GOOGLE_CLIENT_ID", "id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret");
    list.mockReset().mockResolvedValue({
      data: { messages: [{ id: "a" }, { id: "b" }, { id: "c" }] },
    });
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
    const result = gmailFetchRecent("token", null);
    await vi.runAllTimersAsync();
    expect((await result).map((e) => e.externalId)).toEqual(["a", "b", "c"]);
  });

  it("throws rather than dropping a message it cannot fetch", async () => {
    failB(apiError(403, "domainPolicy"));
    await expect(gmailFetchRecent("token", null)).rejects.toThrow("HTTP 403");
  });

  it("skips a message deleted since it was listed", async () => {
    failB(apiError(404));
    const emails = await gmailFetchRecent("token", null);
    expect(emails.map((e) => e.externalId)).toEqual(["a", "c"]);
  });
});
