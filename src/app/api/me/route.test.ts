import { beforeEach, describe, expect, it, vi } from "vitest";

const { calls, auth, deleteUser } = vi.hoisted(() => ({
  calls: [] as string[],
  auth: vi.fn(),
  deleteUser: vi.fn(),
}));
vi.mock("@clerk/nextjs/server", () => ({
  auth,
  clerkClient: async () => ({ users: { deleteUser } }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    connectedAccount: { findMany: async () => [{ provider: "GMAIL" }] },
    user: {
      deleteMany: async ({ where }: { where: { clerkId: string } }) =>
        calls.push(`data ${where.clerkId}`),
    },
  },
}));
vi.mock("@/lib/accounts", () => ({
  endProviderAccess: async () => calls.push("access"),
}));

import { DELETE } from "@/app/api/me/route";

beforeEach(() => {
  calls.length = 0;
  auth.mockResolvedValue({ userId: "clerk_1" });
  deleteUser.mockReset().mockImplementation(async (id: string) => calls.push(`login ${id}`));
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("DELETE /api/me", () => {
  it("deletes the data, ends access, then deletes the login", async () => {
    expect((await DELETE()).status).toBe(200);
    expect(calls).toEqual(["data clerk_1", "access", "login clerk_1", "data clerk_1"]);
  });

  it("reports a failure so the person can try again", async () => {
    deleteUser.mockRejectedValue(new Error("down"));
    expect((await DELETE()).status).toBe(500);
  });

  it("does nothing when no one is signed in", async () => {
    auth.mockResolvedValue({ userId: null });
    expect((await DELETE()).status).toBe(401);
    expect(calls).toEqual([]);
  });
});
