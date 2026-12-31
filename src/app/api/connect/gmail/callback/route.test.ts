import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { exchange, save } = vi.hoisted(() => ({ exchange: vi.fn(), save: vi.fn() }));
vi.mock("@/lib/gmail", () => ({
  GmailNotAllowedError: class extends Error {},
  gmailExchangeCode: exchange,
}));
vi.mock("@/lib/accounts", () => ({ saveConnectedAccount: save }));
vi.mock("@/lib/user", () => ({ requireUserId: async () => "user_1" }));

import { GET } from "@/app/api/connect/gmail/callback/route";
import { GmailNotAllowedError } from "@/lib/gmail";

const finish = () =>
  GET(
    new NextRequest("https://app.test/api/connect/gmail/callback?code=c&state=s", {
      headers: { cookie: "oauth_state_gmail=s" },
    }),
  );

describe("finishing a Gmail connection", () => {
  beforeEach(() => vi.clearAllMocks());

  it("says which box to tick when Gmail access wasn't given", async () => {
    exchange.mockRejectedValue(new GmailNotAllowedError());
    expect((await finish()).headers.get("location")).toContain("connect=gmail_not_allowed");
    expect(save).not.toHaveBeenCalled();
  });

  it("connects when it was", async () => {
    exchange.mockResolvedValue({});
    expect((await finish()).headers.get("location")).toContain("connect=gmail_connected");
    expect(save).toHaveBeenCalledOnce();
  });
});
