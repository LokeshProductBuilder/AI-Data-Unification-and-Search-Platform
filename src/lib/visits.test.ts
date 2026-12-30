import { describe, expect, it } from "vitest";
import { cameFrom, isBot, placeLabel, referrerHost, visitFrom } from "@/lib/visits";

const headers = (extra: Record<string, string> = {}) =>
  new Headers({ "user-agent": "Mozilla/5.0", ...extra });

describe("visitFrom", () => {
  it("keeps the page, where it came from, and the place", () => {
    expect(
      visitFrom(
        { page: "site", referrer: "https://www.linkedin.com/feed/" },
        headers({ "x-vercel-ip-country": "us", "x-vercel-ip-city": "Oakland" }),
      ),
    ).toEqual({
      page: "site",
      referrer: "www.linkedin.com",
      country: "US",
      city: "Oakland",
    });
  });

  it("drops bots, unknown pages and junk referrers", () => {
    expect(visitFrom({ page: "site" }, headers({ "user-agent": "Googlebot" }))).toBeNull();
    expect(visitFrom({ page: "admin" }, headers())).toBeNull();
    expect(visitFrom({ page: "demo", referrer: "not a url" }, headers())?.referrer).toBeNull();
  });

  it("decodes a city and ignores a bad country", () => {
    expect(
      visitFrom(
        { page: "demo" },
        headers({ "x-vercel-ip-country": "USA", "x-vercel-ip-city": "San%20Jose" }),
      ),
    ).toMatchObject({ country: null, city: "San Jose" });
  });
});

describe("visit labels", () => {
  it("names common sources", () => {
    expect(cameFrom(null)).toContain("Typed");
    expect(cameFrom("www.linkedin.com")).toBe("LinkedIn");
    expect(referrerHost("https://Example.COM/a")).toBe("example.com");
    expect(isBot("curl/8")).toBe(true);
    expect(placeLabel("Oakland", "US")).toBe("Oakland, United States");
    expect(placeLabel(null, null)).toBe("Unknown");
  });
});
