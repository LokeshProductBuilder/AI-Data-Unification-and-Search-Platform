import { describe, it, expect } from "vitest";
import { emptyInbox } from "@/lib/empty-inbox";

const gmail = (syncStatus: "SYNCING" | "COMPLETED" | "FAILED") => ({
  provider: "GMAIL" as const,
  syncStatus,
});

describe("emptyInbox", () => {
  it("offers only the filtered provider when that one is missing", () => {
    expect(emptyInbox([gmail("COMPLETED")], "OUTLOOK").connect).toBe("OUTLOOK");
  });

  it("tells syncing, failed and empty mailboxes apart", () => {
    expect(emptyInbox([gmail("SYNCING")], "ALL").syncing).toBe(true);
    expect(emptyInbox([gmail("FAILED")], "ALL").title).toContain("couldn't get");
    expect(emptyInbox([gmail("COMPLETED")], "ALL").title).toBe("No emails yet");
  });
});
