import { beforeEach, describe, it, expect, vi } from "vitest";
import type { NormalizedEmail } from "@/types";

const upsert = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({
  prisma: { email: { upsert }, $executeRaw: vi.fn(), $transaction: vi.fn() },
}));
vi.mock("@/lib/embeddings", () => ({
  embedBatch: async (texts: string[]) => texts.map(() => [0]),
  toVectorLiteral: () => "[0]",
}));

import { openEmail } from "@/lib/email-crypto";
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

beforeEach(() => {
  upsert.mockReset();
  vi.stubEnv("TOKEN_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
});

describe("storeEmails", () => {
  it("removes text the database would reject", async () => {
    expect(await storeEmails("u", "a", "GMAIL", [email])).toBe(1);
    expect(openEmail(upsert.mock.calls[0][0].create)).toMatchObject({
      fromName: "Ann",
      subject: null,
      snippet: null,
      bodyText: "x".repeat(19_999),
    });
  });

  it("never writes an email's text in the clear", async () => {
    await storeEmails("u", "a", "GMAIL", [{ ...email, subject: "Secret plan" }]);
    const { create, update } = upsert.mock.calls[0][0];
    for (const written of [create, update]) {
      const row = JSON.stringify(written);
      expect(row).not.toContain("Secret plan");
      expect(row).not.toContain("xxxx");
      expect(row).not.toContain("@x.com");
    }
  });
});
