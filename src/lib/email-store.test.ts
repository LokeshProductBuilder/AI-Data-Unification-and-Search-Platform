import { describe, it, expect, vi } from "vitest";
import type { NormalizedEmail } from "@/types";

const upsert = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({
  prisma: { email: { upsert }, $executeRaw: vi.fn(), $transaction: vi.fn() },
}));
vi.mock("@/lib/embeddings", () => ({
  embedBatch: async (texts: string[]) => texts.map(() => [0]),
  toVectorLiteral: () => "[0]",
}));

import { storeEmails } from "@/lib/email-store";

const email: NormalizedEmail = {
  externalId: "m1",
  threadId: null,
  fromName: "A\0nn",
  fromEmail: "ann@x.com",
  toEmails: ["me@x.com"],
  subject: null,
  snippet: "\0",
  bodyText: "x".repeat(19_999) + "😀",
  receivedAt: new Date(0),
  isRead: true,
  labels: [],
};

describe("storeEmails", () => {
  it("removes text the database would reject", async () => {
    expect(await storeEmails("u", "a", "GMAIL", [email])).toBe(1);
    expect(upsert.mock.calls[0][0].create).toMatchObject({
      fromName: "Ann",
      subject: null,
      snippet: null,
      bodyText: "x".repeat(19_999),
    });
  });
});
