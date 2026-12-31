import { describe, expect, it } from "vitest";
import { splitText } from "@/lib/file-store";

describe("splitText", () => {
  it("covers the whole text, with overlap so nothing is lost at a cut", () => {
    const text = Array.from({ length: 400 }, (_, i) => `Clause ${i} says something useful.`).join(" ");
    const chunks = splitText(text);
    expect(chunks.length).toBeGreaterThan(5);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(1500);
    for (let i = 0; i < 400; i++) {
      expect(chunks.some((chunk) => chunk.includes(`Clause ${i} says something useful.`))).toBe(true);
    }
  });

  it("handles short, empty and unbroken text", () => {
    expect(splitText("Hello")).toEqual(["Hello"]);
    expect(splitText("  \n ")).toEqual([]);
    expect(splitText("x".repeat(5000)).length).toBe(4);
  });
});
