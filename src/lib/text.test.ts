import { describe, it, expect } from "vitest";
import { htmlToText, safeText, truncateUtf8 } from "@/lib/text";

describe("htmlToText", () => {
  it("decodes named and numeric entities", () => {
    expect(htmlToText("<p>We couldn&#39;t charge you &amp; will retry &mdash; soon&nbsp;</p>")).toBe(
      "We couldn't charge you & will retry — soon",
    );
  });

  it("drops styles, scripts, comments and the document head", () => {
    const html =
      "<head><title>T</title></head><style>p{}</style><!-- a > b --><script>x()</script><p>Hi</p>";
    expect(htmlToText(html)).toBe("Hi");
  });

  it("keeps paragraph breaks and ignores line breaks in the source", () => {
    expect(htmlToText("<p>One\n  line</p>\n<p>Two<br/>Three</p><div></div><div></div><div>Four</div>")).toBe(
      "One line\nTwo\nThree\n\nFour",
    );
  });

  it("does not treat escaped markup as tags", () => {
    expect(htmlToText("<p>Use &lt;b&gt; for bold</p>")).toBe("Use <b> for bold");
  });
});

describe("safeText", () => {
  it("removes null characters", () => {
    expect(safeText("a\0b")).toBe("ab");
  });

  it("drops an emoji the length limit cuts in half, and keeps whole ones", () => {
    expect(safeText("hi 😀", 4)).toBe("hi ");
    expect(safeText("hi 😀", 5)).toBe("hi 😀");
  });

  it("removes stray low surrogates", () => {
    expect(safeText("a\uDE00b")).toBe("ab");
  });
});

describe("truncateUtf8", () => {
  it("limits by bytes without splitting a character", () => {
    expect(truncateUtf8("hello", 5)).toBe("hello");
    expect(truncateUtf8("hello", 4)).toBe("hell");
    expect(truncateUtf8("日本語", 7)).toBe("日本");
  });
});
