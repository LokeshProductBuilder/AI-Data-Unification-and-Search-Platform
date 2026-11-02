/**
 * Helpers for turning the `[n]` citation markers Claude writes into interactive
 * references in the UI. Kept as a pure function so it can be unit-tested without
 * rendering the component.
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
