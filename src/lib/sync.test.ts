import { describe, it, expect, vi, beforeEach } from "vitest";

const { updateMany, send } = vi.hoisted(() => ({ updateMany: vi.fn(), send: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { connectedAccount: { updateMany } } }));
vi.mock("@/inngest/client", () => ({ inngest: { send } }));

import { requestSync } from "@/lib/sync";

const statuses = () => updateMany.mock.calls.map(([arg]) => arg.data.syncStatus);

describe("requestSync", () => {
  beforeEach(() => {
    updateMany.mockReset();
    send.mockReset();
  });

  it("marks the mailboxes as syncing and queues a job for each", async () => {
    await requestSync([
      { id: "a", provider: "GMAIL" },
      { id: "b", provider: "OUTLOOK" },
    ]);
    expect(statuses()).toEqual(["SYNCING"]);
    expect(send.mock.calls[0][0]).toHaveLength(2);
  });

  it("does not leave a mailbox stuck on syncing when queuing fails", async () => {
    send.mockRejectedValue(new Error("queue down"));
    await expect(requestSync([{ id: "a", provider: "GMAIL" }])).rejects.toThrow("queue down");
    expect(statuses()).toEqual(["SYNCING", "FAILED"]);
    expect(updateMany.mock.calls[1][0].where).toEqual({ id: { in: ["a"] } });
  });
});
