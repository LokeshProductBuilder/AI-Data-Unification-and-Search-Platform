import { describe, it, expect, vi } from "vitest";

const queryRaw = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: queryRaw } }));

import { limitMessage, SEARCHES_PER_DAY, SEARCHES_PER_WINDOW, takeSearchSlot } from "@/lib/rate-limit";

const now = new Date("2026-01-01T00:00:30Z");
const windowStart = new Date("2026-01-01T00:00:00Z");
const day = { dayStart: new Date("2025-12-31T03:00:00Z"), dayCount: 5 };

describe("takeSearchSlot", () => {
  it("allows searches up to the limit", async () => {
    queryRaw.mockResolvedValue([{ ...day, windowStart, count: SEARCHES_PER_WINDOW }]);
    expect(await takeSearchSlot("u", now)).toBe(0);
  });

  it("says how long to wait past the limit", async () => {
    queryRaw.mockResolvedValue([{ ...day, windowStart, count: SEARCHES_PER_WINDOW + 1 }]);
    expect(await takeSearchSlot("u", now)).toBe(30);
  });

  it("stops after the day's limit until the day is up", async () => {
    queryRaw.mockResolvedValue([
      { ...day, windowStart, count: 1, dayCount: SEARCHES_PER_DAY + 1 },
    ]);
    expect(await takeSearchSlot("u", now)).toBe(3 * 3600 - 30);
  });
});

describe("limitMessage", () => {
  it("says which limit was reached and how long is left", () => {
    expect(limitMessage(1)).toContain("in 1 second.");
    expect(limitMessage(60)).toContain("in 60 seconds.");
    expect(limitMessage(61)).toContain("30 questions today");
    expect(limitMessage(61)).toContain("within an hour");
    expect(limitMessage(3 * 3600 - 30)).toContain("in about 3 hours");
  });
});
