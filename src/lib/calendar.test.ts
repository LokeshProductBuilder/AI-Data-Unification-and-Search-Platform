import { describe, expect, it } from "vitest";
import { normalizeEvent } from "@/lib/calendar";

const LA = "America/Los_Angeles";

describe("normalizeEvent", () => {
  it("writes the time in the person's own time zone", () => {
    const event = normalizeEvent(
      {
        id: "1",
        summary: "Dinner",
        location: "Luna",
        // Already the next day in UTC.
        start: { dateTime: "2027-01-08T03:00:00Z" },
        end: { dateTime: "2027-01-08T05:00:00Z" },
        attendees: [
          { self: true, email: "me@x.com", responseStatus: "declined" },
          { displayName: "Sarah", email: "s@x.com" },
          { resource: true, displayName: "Room 4" },
        ],
        description: "<p>Bring the <b>gift</b></p>",
      },
      LA,
    );
    const body = event!.bodyText!.replace(/\u202f/g, " ");
    expect(body).toContain("When: Thursday, January 7, 2027, 7:00 PM to 9:00 PM (America/Los_Angeles)");
    expect(body).toContain("With: Sarah\nYour reply: not going");
    expect(body).toContain("Bring the gift");
    expect(body).not.toContain("Room 4");
  });

  it("ends an all-day event on its last day, not the day after", () => {
    const one = normalizeEvent({ id: "1", start: { date: "2027-01-07" }, end: { date: "2027-01-08" } }, LA)!;
    expect(one.snippet).toBe("Thursday, January 7, 2027 (all day)");
    expect(one.subject).toBe("(untitled event)");
    const trip = normalizeEvent({ id: "2", start: { date: "2027-01-07" }, end: { date: "2027-01-10" } }, LA)!;
    expect(trip.snippet).toBe("Thursday, January 7, 2027 to Saturday, January 9, 2027 (all day)");
  });

  it("skips cancelled events and working locations", () => {
    const start = { date: "2027-01-07" };
    expect(normalizeEvent({ id: "1", status: "cancelled", start }, LA)).toBeNull();
    expect(normalizeEvent({ id: "2", eventType: "workingLocation", start }, LA)).toBeNull();
  });
});
