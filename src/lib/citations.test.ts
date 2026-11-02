import { describe, it, expect } from "vitest";
import { parseAnswerCitations } from "@/lib/citations";

describe("parseAnswerCitations", () => {
  it("returns a single text segment when there are no citations", () => {
    expect(parseAnswerCitations("no citations here")).toEqual([
      { type: "text", value: "no citations here" },
    ]);
  });

  it("splits a citation out of surrounding text", () => {
    expect(parseAnswerCitations("Stripe retried the charge [1].")).toEqual([
      { type: "text", value: "Stripe retried the charge " },
      { type: "citation", index: 1 },
      { type: "text", value: "." },
    ]);
  });

  it("handles consecutive and multi-digit markers", () => {
    expect(parseAnswerCitations("See [1][12] for details")).toEqual([
      { type: "text", value: "See " },
      { type: "citation", index: 1 },
      { type: "citation", index: 12 },
      { type: "text", value: " for details" },
    ]);
  });

  it("handles a marker at the very start", () => {
    expect(parseAnswerCitations("[3] says so")).toEqual([
      { type: "citation", index: 3 },
      { type: "text", value: " says so" },
    ]);
  });

  it("returns an empty array for an empty string", () => {
    expect(parseAnswerCitations("")).toEqual([]);
  });
});
