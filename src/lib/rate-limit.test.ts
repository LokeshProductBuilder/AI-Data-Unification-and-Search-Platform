import { describe, it, expect, vi } from "vitest";

const queryRaw = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: queryRaw } }));

import { SEARCHES_PER_WINDOW, takeSearchSlot } from "@/lib/rate-limit";

const now = new Date("2026-01-01T00:00:30Z");
const windowStart = new Date("2026-01-01T00:00:00Z");

describe("takeSearchSlot", () => {
  it("allows searches up to the limit", async () => {
    queryRaw.mockResolvedValue([{ windowStart, count: SEARCHES_PER_WINDOW }]);
    expect(await takeSearchSlot("u", now)).toBe(0);
  });

  it("says how long to wait past the limit", async () => {
    queryRaw.mockResolvedValue([{ windowStart, count: SEARCHES_PER_WINDOW + 1 }]);
    expect(await takeSearchSlot("u", now)).toBe(30);
  });
});
