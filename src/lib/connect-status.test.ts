import { describe, it, expect } from "vitest";
import { connectNotice, oauthErrorStatus } from "@/lib/connect-status";

describe("connect status", () => {
  it("tells cancelling apart from failing", () => {
    expect(connectNotice(oauthErrorStatus("access_denied"))?.tone).toBe("info");
    expect(connectNotice(oauthErrorStatus("server_error"))?.tone).toBe("error");
  });

  it("ignores missing and unknown statuses", () => {
    expect(connectNotice(undefined)).toBeNull();
    expect(connectNotice("<b>hi</b>")).toBeNull();
    expect(connectNotice("constructor")).toBeNull();
  });
});
