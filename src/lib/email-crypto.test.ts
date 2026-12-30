import { beforeEach, describe, expect, it, vi } from "vitest";
import { openEmail, sealEmail } from "@/lib/email-crypto";

const email = {
  id: "em_1",
  fromName: "Ann",
  fromEmail: "ann@x.com",
  toEmails: ["me@x.com", "you@x.com"],
  subject: "enc1:not really encrypted",
  snippet: null,
  bodyText: "The code is 1234 😀",
};

beforeEach(() => {
  vi.stubEnv("TOKEN_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
});

describe("email encryption", () => {
  it("leaves nothing readable and opens to the original", () => {
    const sealed = sealEmail(email);
    const stored = JSON.stringify(sealed);
    for (const text of ["Ann", "x.com", "not really", "1234"]) {
      expect(stored).not.toContain(text);
    }
    expect(sealed.id).toBe("em_1");
    expect(sealed.snippet).toBeNull();
    expect(openEmail(sealed)).toEqual(email);
  });

  it("opens rows saved before encryption was added", () => {
    const old = { ...email, subject: "Hello" };
    expect(openEmail(old)).toEqual(old);
  });

  it("only touches the fields that were selected", () => {
    expect(openEmail({ subject: "Hi" })).toEqual({ subject: "Hi" });
  });
});
