import { describe, it, expect } from "vitest";
import { emptyInbox } from "@/lib/empty-inbox";

const gmail = (syncStatus: "SYNCING" | "COMPLETED" | "FAILED") => ({
  provider: "GMAIL" as const,
  syncStatus,
});

describe("emptyInbox", () => {
  it("offers both providers when nothing is connected", () => {
    expect(emptyInbox([], "ALL").connect).toEqual(["GMAIL", "OUTLOOK"]);
  });

  it("offers only the filtered provider when that one is missing", () => {
    expect(emptyInbox([gmail("COMPLETED")], "OUTLOOK").connect).toEqual(["OUTLOOK"]);
  });

  it("tells syncing, failed and empty mailboxes apart", () => {
    expect(emptyInbox([gmail("SYNCING")], "ALL").syncing).toBe(true);
    expect(emptyInbox([gmail("FAILED")], "ALL").title).toContain("didn't finish");
    expect(emptyInbox([gmail("COMPLETED")], "ALL").title).toBe("No emails yet");
  });
});
