import { describe, it, expect } from "vitest";
import { parseAnswer, parseAnswerCitations } from "@/lib/citations";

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

describe("parseAnswer", () => {
  const plain = (value: string) => ({ type: "text", value, bold: false });
  const bold = (value: string) => ({ type: "text", value, bold: true });
  const shown = (text: string) =>
    parseAnswer(text)
      .flatMap((b) => (b.type === "list" ? b.items.flat() : b.spans))
      .map((s) => (s.type === "text" ? s.value : `[${s.index}]`))
      .join("");

  it("draws bold, bullets and citations without leaving any stars", () => {
    expect(
      parseAnswer("You have **one bill** [1].\n\n- **Due date:** none given\n- **Plan:** $50 [2]"),
    ).toEqual([
      {
        type: "paragraph",
        spans: [
          plain("You have "),
          bold("one bill"),
          plain(" "),
          { type: "citation", index: 1, bold: false },
          plain("."),
        ],
      },
      {
        type: "list",
        start: null,
        items: [
          [bold("Due date:"), plain(" none given")],
          [bold("Plan:"), plain(" $50 "), { type: "citation", index: 2, bold: false }],
        ],
      },
    ]);
  });

  it("keeps numbered steps together, even with blank lines between them", () => {
    expect(parseAnswer("1. First\n\n2. Second")).toEqual([
      { type: "list", start: 1, items: [[plain("First")], [plain("Second")]] },
    ]);
  });

  it("never shows half-written bold while an answer streams in", () => {
    const answer = "Paid **$40.00 copay** today";
    for (let i = 1; i <= answer.length; i++) expect(shown(answer.slice(0, i))).not.toContain("*");
  });

  it("leaves stars that belong to the text", () => {
    expect(shown("Visa ****4242 and 5 * 3 = 15")).toBe("Visa ****4242 and 5 * 3 = 15");
    expect(shown("**Card ****4242 declined** today")).toContain("****4242");
  });

  it("treats a heading as a bold line", () => {
    expect(parseAnswer("## Bills")).toEqual([{ type: "paragraph", spans: [bold("Bills")] }]);
  });
});
