import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as connectGmail } from "@/app/api/connect/gmail/route";
import { GET as connectOutlook } from "@/app/api/connect/outlook/route";
import { GET as connectCalendar } from "@/app/api/connect/calendar/route";
import { GET as connectDrive } from "@/app/api/connect/drive/route";

vi.mock("@clerk/nextjs/server", () => ({ auth: async () => ({ userId: "user_1" }) }));

const KEYS = ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "MICROSOFT_CLIENT_ID"];

describe("starting a mailbox connection", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.test");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("returns to the dashboard with a message when the keys are missing", async () => {
    for (const key of KEYS) vi.stubEnv(key, "");
    expect((await connectGmail()).headers.get("location")).toBe(
      "https://app.test/dashboard?connect=unavailable",
    );
    expect((await connectOutlook()).headers.get("location")).toBe(
      "https://app.test/dashboard?connect=outlook_soon",
    );
    expect((await connectDrive()).headers.get("location")).toBe(
      "https://app.test/dashboard?connect=unavailable",
    );
  });

  it("goes to the provider when the keys are set", async () => {
    for (const key of KEYS) vi.stubEnv(key, "set");
    expect((await connectGmail()).headers.get("location")).toContain("accounts.google.com");
    expect((await connectOutlook()).headers.get("location")).toContain("login.microsoftonline.com");
    expect((await connectDrive()).headers.get("location")).toContain("accounts.google.com");
    const calendar = new URL((await connectCalendar()).headers.get("location")!).searchParams;
    expect(calendar.get("scope")).toContain("calendar.events.owned.readonly");
    const drive = new URL((await connectDrive()).headers.get("location")!).searchParams;
    expect(drive.get("scope")).toContain("drive.file");
    // The picker puts this token in the browser, so it can't inherit Gmail access.
    expect(drive.get("include_granted_scopes")).not.toBe("true");
  });
});
