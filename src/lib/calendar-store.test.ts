import { beforeEach, describe, expect, it, vi } from "vitest";

const { email, storeEmails } = vi.hoisted(() => ({
  email: { findMany: vi.fn(), deleteMany: vi.fn() },
  storeEmails: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { email } }));
vi.mock("@/lib/email-store", () => ({ storeEmails }));
vi.mock("@/lib/sync", () => ({ requestSync: vi.fn() }));
vi.mock("@/lib/email-crypto", () => ({ openEmail: (row: object) => row }));

import { asksAboutSchedule, replaceEvents } from "@/lib/calendar-store";
import type { NormalizedEmail } from "@/types";

const event = (externalId: string, bodyText = "x", day = 7) =>
  ({ externalId, subject: externalId, bodyText, receivedAt: new Date(2027, 0, day) }) as NormalizedEmail;

describe("replaceEvents", () => {
  beforeEach(() => vi.resetAllMocks());

  it("deletes what's gone and only saves what's new, edited or moved", async () => {
    email.findMany.mockResolvedValue(
      [event("same"), event("edited"), event("moved"), event("gone")].map((e) => ({ ...e, id: `row_${e.externalId}` })),
    );
    await replaceEvents("u", "acc", [event("same"), event("edited", "y"), event("moved", "x", 9), event("new")]);
    expect(email.deleteMany).toHaveBeenCalledWith({ where: { accountId: "acc", id: { in: ["row_gone"] } } });
    expect(storeEmails.mock.calls[0].slice(0, 3)).toEqual(["u", "acc", "CALENDAR"]);
    expect(storeEmails.mock.calls[0][3].map((e: NormalizedEmail) => e.externalId)).toEqual(["edited", "moved", "new"]);
  });
});

describe("asksAboutSchedule", () => {
  it("spots questions that need dates", () => {
    for (const q of ["What's on tomorrow?", "Am I free Friday?", "When is my dentist appointment?", "What did I do last week?"])
      expect(asksAboutSchedule(q), q).toBe(true);
    for (const q of ["Did my payment fail?", "What does the lease say about pets?"])
      expect(asksAboutSchedule(q), q).toBe(false);
  });
});
