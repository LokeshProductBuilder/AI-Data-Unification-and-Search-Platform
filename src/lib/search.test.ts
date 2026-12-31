import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock the DB + embedding layers so we can test the query wiring in isolation.
const queryRaw = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { $queryRaw: (...args: unknown[]) => queryRaw(...args) },
}));
vi.mock("@/lib/embeddings", () => ({
  embedText: vi.fn(async () => [0.1, 0.2, 0.3]),
  toVectorLiteral: (v: number[]) => `[${v.join(",")}]`,
}));

import { semanticSearch } from "@/lib/search";
import { embedText } from "@/lib/embeddings";

const sampleRow = {
  id: "em_1",
  provider: "GMAIL" as const,
  fromName: "Stripe",
  fromEmail: "billing@stripe.com",
  subject: "Payment failed",
  snippet: "Your card was declined.",
  bodyText: "Your card was declined.",
  receivedAt: new Date("2026-06-03T10:00:00.000Z"),
  similarity: 0.87,
};

beforeEach(() => {
  queryRaw.mockReset();
  vi.mocked(embedText).mockClear();
});

describe("semanticSearch", () => {
  it("embeds the query text before searching", async () => {
    queryRaw.mockResolvedValue([]);
    await semanticSearch("user_123", "when is my payment due");
    expect(embedText).toHaveBeenCalledWith("when is my payment due");
  });

  it("returns the rows produced by the vector query", async () => {
    queryRaw.mockResolvedValueOnce([sampleRow]).mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    const rows = await semanticSearch("user_123", "payment");
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe("em_1");
    expect(rows[0].similarity).toBeCloseTo(0.87);
  });

  it("ranks files together with emails, joining the parts of a file in order", async () => {
    const part = {
      id: "df_1",
      provider: "UPLOAD" as const,
      name: "Lease.pdf",
      modifiedAt: new Date("2026-06-04T10:00:00.000Z"),
    };
    const file = { ...part, position: 6, text: "No pets.", similarity: 0.95 };
    const intro = { ...part, position: 0, text: "Lease of flat 2.", similarity: 0.5 };
    queryRaw.mockResolvedValueOnce([sampleRow]).mockResolvedValueOnce([]).mockResolvedValueOnce([file, intro]);
    const rows = await semanticSearch("user_123", "rollback");
    expect(rows.map((r) => [r.provider, r.subject])).toEqual([
      ["UPLOAD", "Lease.pdf"],
      ["GMAIL", "Payment failed"],
    ]);
    expect(rows[0].bodyText).toBe("Lease of flat 2.\n[…]\nNo pets.");
    // Every query must be limited to this person.
    for (const call of queryRaw.mock.calls) expect(call.slice(1)).toContain("user_123");
  });

  it("keeps one of each repeating event, so meetings can't crowd out email", async () => {
    const event = { ...sampleRow, provider: "CALENDAR" as const, subject: "Standup", similarity: 0.99 };
    queryRaw
      .mockResolvedValueOnce([sampleRow])
      .mockResolvedValueOnce([{ ...event, id: "ev_1" }, { ...event, id: "ev_2" }])
      .mockResolvedValueOnce([]);
    const rows = await semanticSearch("user_123", "standup", 2);
    expect(rows.map((r) => r.id)).toEqual(["ev_1", "em_1"]);
  });

  it("scopes the query to the user and defaults the limit to 20", async () => {
    queryRaw.mockResolvedValue([]);
    await semanticSearch("user_123", "payment");

    // Tagged-template call: [strings, ...interpolatedValues]
    const values = queryRaw.mock.calls[0].slice(1);
    expect(values).toContain("user_123");
    expect(values).toContain(20);
  });

  it("respects a custom limit", async () => {
    queryRaw.mockResolvedValue([]);
    await semanticSearch("user_123", "payment", 5);

    const values = queryRaw.mock.calls[0].slice(1);
    expect(values).toContain(5);
    expect(values).not.toContain(20);
  });
});
