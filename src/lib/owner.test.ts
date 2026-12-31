import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isOwner, ownLogins } from "@/lib/owner";

const ORIGINAL = process.env.OWNER_CLERK_ID;

beforeEach(() => {
  process.env.OWNER_CLERK_ID = "user_owner";
});

afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.OWNER_CLERK_ID;
  else process.env.OWNER_CLERK_ID = ORIGINAL;
});

describe("ownLogins", () => {
  it("lists the owner and any test logins, without blanks", () => {
    process.env.OWNER_TEST_CLERK_IDS = "user_test, ,user_other";
    expect(ownLogins()).toEqual(["user_owner", "user_test", "user_other"]);
    delete process.env.OWNER_TEST_CLERK_IDS;
    expect(ownLogins()).toEqual(["user_owner"]);
  });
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
