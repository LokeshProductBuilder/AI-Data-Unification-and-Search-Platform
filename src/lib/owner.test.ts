import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isOwner } from "@/lib/owner";

const ORIGINAL = process.env.OWNER_CLERK_ID;

beforeEach(() => {
  process.env.OWNER_CLERK_ID = "user_owner";
});

afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.OWNER_CLERK_ID;
  else process.env.OWNER_CLERK_ID = ORIGINAL;
});

describe("isOwner", () => {
  it("matches only the configured owner", () => {
    expect(isOwner("user_owner")).toBe(true);
    expect(isOwner("user_friend")).toBe(false);
    expect(isOwner(null)).toBe(false);
  });

  it("lets nobody in when the owner isn't set", () => {
    delete process.env.OWNER_CLERK_ID;
    expect(isOwner("user_owner")).toBe(false);
  });
});
