import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

vi.mock("@/lib/user", () => ({ requireUserId: async () => "user_1" }));
vi.mock("@/lib/search", () => ({
  semanticSearch: async () => [
    {
      id: "e1",
      provider: "GMAIL",
      fromName: "Stripe",
      fromEmail: "billing@stripe.com",
      subject: "Payment failed",
      snippet: null,
      bodyText: "Your card was declined.",
      receivedAt: new Date("2026-01-01T00:00:00Z"),
      similarity: 0.9,
    },
  ],
}));

const stream = vi.fn();
vi.mock("@/lib/anthropic", () => ({
  CLAUDE_MODEL: "test-model",
  anthropic: () => ({ messages: { stream } }),
}));

import { POST } from "@/app/api/search/route";

function claudeReplies(text: string, stop_reason: string) {
  stream.mockReturnValue({
    on: (_event: string, cb: (t: string) => void) => text && cb(text),
    finalMessage: async () => ({
      stop_reason,
      content: [
        { type: "thinking", thinking: "" },
        ...(text ? [{ type: "text", text }] : []),
      ],
    }),
  });
}

async function ask() {
  const req = new Request("http://localhost/api/search", {
    method: "POST",
    body: JSON.stringify({ query: "what happened to my payment?" }),
  });
  const body = await (await POST(req as NextRequest)).text();
  const events = body.trim().split("\n").map((line) => JSON.parse(line));
  expect(events[0].type).toBe("sources");
  return events.slice(1);
}

describe("POST /api/search", () => {
  beforeEach(() => {
    stream.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("streams the answer after the sources", async () => {
    claudeReplies("Your card was declined [1].", "end_turn");
    expect(await ask()).toEqual([
      { type: "delta", text: "Your card was declined [1]." },
      { type: "done" },
    ]);
  });

  it("reports an error when the model used its limit without answering", async () => {
    claudeReplies("", "max_tokens");
    expect(await ask()).toEqual([
      { type: "error", message: "The model failed to respond." },
    ]);
  });

  it("says so when the answer was cut short", async () => {
    claudeReplies("Your card was", "max_tokens");
    const events = await ask();
    expect(events[1].text).toContain("cut short");
    expect(events[2]).toEqual({ type: "done" });
  });

  it("reports a refusal", async () => {
    claudeReplies("", "refusal");
    expect(await ask()).toEqual([
      { type: "error", message: "The model declined to answer this question." },
    ]);
  });
});
