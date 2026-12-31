import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { docxText, uploadType } from "@/lib/read-file";

const docx = (body: string) =>
  zipSync({ "word/document.xml": strToU8(`<w:document><w:body>${body}</w:body></w:document>`) });
const p = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;

describe("docxText", () => {
  it("keeps paragraphs and special characters", () => {
    expect(docxText(docx(p("Pets &amp; guests") + p("No dogs.")))).toBe("Pets & guests\nNo dogs.");
  });

  it("leaves out text deleted with tracked changes", () => {
    expect(docxText(docx(p("Rent is $5") + `<w:del w:id="1">${p("SECRET")}</w:del>`))).not.toContain("SECRET");
    // A deleted paragraph mark is an empty tag, and must not swallow what follows.
    const mark = `<w:p><w:pPr><w:rPr><w:del w:id="2"/></w:rPr></w:pPr></w:p>`;
    expect(docxText(docx(mark + p("Keep me") + `<w:del w:id="3">${p("SECRET")}</w:del>`))).toBe("Keep me");
  });

  it("refuses something that isn't a Word file", () => {
    expect(() => docxText(strToU8("hello"))).toThrow();
    expect(() => docxText(zipSync({ "other.txt": strToU8("hi") }))).toThrow();
  });
});

describe("uploadType", () => {
  it("goes by the file name", () => {
    expect(uploadType("Lease.PDF")).toBe("application/pdf");
    expect(uploadType("a.b.md")).toBe("text/markdown");
    for (const name of ["photo.png", "old.doc", "app.exe", "pdf"]) expect(uploadType(name)).toBeNull();
  });
});
