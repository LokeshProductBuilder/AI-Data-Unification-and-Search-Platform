import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

const searchEntry = vi.hoisted(() => ({
  findMany: vi.fn(),
  upsert: vi.fn(),
  deleteMany: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { searchEntry } }));
vi.mock("@/lib/user", () => ({ requireUserId: async () => "user_1" }));

import { DELETE as clear, PUT } from "@/app/api/searches/route";
import { DELETE as remove } from "@/app/api/searches/[id]/route";

const put = (body: unknown) =>
  PUT(
    new Request("http://localhost/api/searches", {
      method: "PUT",
      body: JSON.stringify(body),
    }) as NextRequest,
  );

beforeEach(() => {
  searchEntry.findMany.mockReset().mockResolvedValue([]);
  searchEntry.upsert.mockReset().mockResolvedValue({ id: "s1", query: "q", saved: true });
  searchEntry.deleteMany.mockReset().mockResolvedValue({ count: 1 });
});

describe("/api/searches", () => {
  it("saves a trimmed question for the signed-in user", async () => {
    expect((await put({ query: "  q ", saved: true })).status).toBe(200);
    expect(searchEntry.upsert.mock.calls[0][0].where).toEqual({
      userId_query: { userId: "user_1", query: "q" },
    });
  });

  it.each([{}, { query: " ", saved: true }, { query: "q" }, { query: "x".repeat(501), saved: true }])(
    "rejects %j",
    async (body) => {
      expect((await put(body)).status).toBe(400);
      expect(searchEntry.upsert).not.toHaveBeenCalled();
    },
  );

  it("keeps saved questions when clearing, and only touches this user's", async () => {
    await clear();
    expect(searchEntry.deleteMany).toHaveBeenCalledWith({
      where: { userId: "user_1", saved: false },
    });
  });

  it("only removes an entry that belongs to the user", async () => {
    searchEntry.deleteMany.mockResolvedValue({ count: 0 });
    const res = await remove({} as NextRequest, { params: Promise.resolve({ id: "s9" }) });
    expect(res.status).toBe(404);
    expect(searchEntry.deleteMany).toHaveBeenCalledWith({
      where: { id: "s9", userId: "user_1" },
    });
  });
});
