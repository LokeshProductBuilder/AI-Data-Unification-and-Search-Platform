import { describe, expect, it } from "vitest";
import { isDriveFileId } from "@/lib/drive";

describe("Drive file ids", () => {
  it("accepts a normal Google file id", () => {
    expect(isDriveFileId("1A2b3C4d5E6f7G8h9I0j")).toBe(true);
  });

  it("rejects ids that are too short or contain other characters", () => {
    expect(isDriveFileId("short")).toBe(false);
    expect(isDriveFileId("abc/../../secret")).toBe(false);
    expect(isDriveFileId("")).toBe(false);
  });
});
