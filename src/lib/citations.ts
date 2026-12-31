/**
 * Helpers for turning what Claude writes (`[n]` citation markers and light
 * Markdown) into pieces the UI can draw. Kept as pure functions so they can be
 * unit-tested without rendering the component.
 */

export type AnswerSegment =
  | { type: "text"; value: string }
  | { type: "citation"; index: number };

/**
 * Split an answer string into text and citation segments. A citation is a
 * bracketed number such as `[1]`. Consecutive markers like `[1][2]` each become
 * their own segment, and multi-digit numbers are supported.
 */
export function parseAnswerCitations(text: string): AnswerSegment[] {
  const segments: AnswerSegment[] = [];
  const marker = /\[(\d+)\]/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = marker.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: "text", value: text.slice(lastIndex, match.index) });
    }
    segments.push({ type: "citation", index: Number(match[1]) });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ type: "text", value: text.slice(lastIndex) });
  }

  return segments;
}

export type AnswerSpan = AnswerSegment & { bold: boolean };

export type AnswerBlock =
  | { type: "paragraph"; spans: AnswerSpan[] }
  | { type: "list"; start: number | null; items: AnswerSpan[][] };

// Exactly two stars: card numbers such as ****4242 have to survive.
const BOLD = /(?<!\*)\*\*(?!\*)(?=\S)(.+?)(?<=\S)(?<!\*)\*\*(?!\*)/g;
const ITALIC = /(?<![\w*])\*(?=[^\s*])([^*]+?)(?<=\S)\*(?![\w*])/g;

function parseSpans(text: string): AnswerSpan[] {
  const spans: AnswerSpan[] = [];
  const add = (part: string, bold: boolean) => {
    for (const segment of parseAnswerCitations(part.replace(ITALIC, "$1"))) {
      spans.push({ ...segment, bold });
    }
  };
  let last = 0;
  for (const match of text.matchAll(BOLD)) {
    add(text.slice(last, match.index), false);
    add(match[1], true);
    last = match.index + match[0].length;
  }
  // An answer still being written can end partway through a bold phrase.
  add(text.slice(last).replace(/(?<!\*)\*\*(?=[^\s*]|$)|(?<!\*)\*$/g, ""), false);
  return spans;
}

/** Split an answer into paragraphs and lists, with bold text and citations marked. */
export function parseAnswer(text: string): AnswerBlock[] {
  const blocks: AnswerBlock[] = [];
  let paragraph: string[] = [];
  const endParagraph = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: "paragraph", spans: parseSpans(paragraph.join("\n")) });
    }
    paragraph = [];
  };

  for (const line of text.split("\n")) {
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*(\d{1,2})[.)]\s+(.*)$/.exec(line);
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      endParagraph();
      const item = parseSpans(bullet ? bullet[1] : numbered![2]);
      const previous = blocks.at(-1);
      if (previous?.type === "list" && (previous.start === null) === Boolean(bullet)) {
        previous.items.push(item);
      } else {
        blocks.push({ type: "list", start: numbered ? Number(numbered[1]) : null, items: [item] });
      }
    } else if (heading) {
      endParagraph();
      blocks.push({
        type: "paragraph",
        spans: parseSpans(heading[1]).map((span) => ({ ...span, bold: true })),
      });
    } else if (line.trim() === "") {
      endParagraph();
    } else {
      paragraph.push(line);
    }
  }
  endParagraph();
  return blocks;
}
