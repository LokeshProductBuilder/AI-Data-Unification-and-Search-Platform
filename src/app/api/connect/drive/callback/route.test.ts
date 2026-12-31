import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { exchange, save } = vi.hoisted(() => ({ exchange: vi.fn(), save: vi.fn() }));
vi.mock("@/lib/drive", () => ({ driveExchangeCode: exchange }));
vi.mock("@/lib/accounts", () => ({ saveConnectedAccount: save }));
vi.mock("@/lib/user", () => ({ requireUserId: async () => "user_1" }));

import { GET } from "@/app/api/connect/drive/callback/route";

const finish = (scope: string) => {
  exchange.mockResolvedValue({ scope });
  return GET(
    new NextRequest("https://app.test/api/connect/drive/callback?code=c&state=s", {
      headers: { cookie: "oauth_state_drive=s" },
    }),
  );
};

describe("finishing a Google Drive connection", () => {
  beforeEach(() => save.mockReset());

  it("doesn't connect when the Drive box was left unticked", async () => {
    const res = await finish("openid email");
    expect(res.headers.get("location")).toContain("connect=drive_not_allowed");
    expect(save).not.toHaveBeenCalled();
  });

  it("connects when Drive access was given", async () => {
    const res = await finish("openid https://www.googleapis.com/auth/drive.file");
    expect(res.headers.get("location")).toContain("connect=drive_connected");
    expect(save).toHaveBeenCalledOnce();
  });
});
