import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { count, create } = vi.hoisted(() => ({
  count: vi.fn(),
  create: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { siteVisit: { count, create } } }));

import { POST } from "@/app/api/visit/route";

function post(body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest("https://app.test/api/visit", {
    method: "POST",
    headers: { "user-agent": "Mozilla/5.0", "content-type": "text/plain", ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  count.mockReset().mockResolvedValue(0);
  create.mockReset().mockResolvedValue({});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("recording a website visit", () => {
  it("saves a real visit without an address", async () => {
    const res = await POST(
      post(
        { page: "site", referrer: "https://www.linkedin.com/" },
        { "x-vercel-ip-country": "US", "x-vercel-ip-city": "Oakland" },
      ),
    );
    expect(res.status).toBe(204);
    expect(create).toHaveBeenCalledWith({
      data: {
        page: "site",
        referrer: "www.linkedin.com",
        country: "US",
        city: "Oakland",
      },
    });
  });

  it("ignores bots and floods", async () => {
    await POST(post({ page: "site" }, { "user-agent": "Googlebot" }));
    expect(create).not.toHaveBeenCalled();
    count.mockResolvedValue(60);
    await POST(post({ page: "demo" }));
    expect(create).not.toHaveBeenCalled();
  });
});
