import { describe, expect, it } from "vitest";
import { sourceTabs, splitEvents } from "@/lib/source-tabs";

const tabs = (...providers: Parameters<typeof sourceTabs>[0][number]["provider"][]) =>
  sourceTabs(providers.map((provider) => ({ provider }))).map((tab) => tab.label);

describe("sourceTabs", () => {
  it("shows only what's connected, once each", () => {
    expect(tabs("DRIVE", "GMAIL", "GMAIL", "CALENDAR")).toEqual(["Gmail", "Calendar", "Drive"]);
    expect(tabs("UPLOAD")).toEqual(["Uploads"]);
  });

  it("adds All mail when there are two kinds of mailbox", () => {
    expect(tabs("GMAIL", "OUTLOOK")).toEqual(["All mail", "Gmail", "Outlook"]);
  });
});

describe("splitEvents", () => {
  it("keeps earlier today as upcoming, and orders each part from now outward", () => {
    const at = (day: number, hour = 9) => ({ receivedAt: new Date(2027, 0, day, hour).toISOString() });
    const [old, older, today, later] = [at(6), at(2), at(7, 8), at(12)];
    expect(splitEvents([later, older, today, old], new Date(2027, 0, 7, 15))).toEqual({
      upcoming: [today, later],
      past: [old, older],
    });
  });
});
