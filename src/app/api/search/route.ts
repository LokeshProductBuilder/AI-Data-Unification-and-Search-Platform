import { NextRequest } from "next/server";
import { requireUserId } from "@/lib/user";
import { semanticSearch } from "@/lib/search";
import { asksAboutSchedule, eventsAround } from "@/lib/calendar-store";
import { anthropic, CLAUDE_MODEL } from "@/lib/anthropic";
import { limitMessage, takeSearchSlot } from "@/lib/rate-limit";
import { MAX_QUERY_LENGTH, parseQuery, recordSearch } from "@/lib/search-history";
import { safeText } from "@/lib/text";
import type { SearchCitation } from "@/types";

export const runtime = "nodejs";
export const maxDuration = 60;

// Claude's thinking counts toward this limit as well as the visible answer, so
// it needs headroom beyond the length of answer we expect.
const MAX_TOKENS = 4096;

const SYSTEM_PROMPT = `You are Unify, an assistant that answers questions about the user's own email.
You are given the most relevant emails from their Gmail and Outlook accounts, files they uploaded or picked from Google Drive, and events from their Google Calendar.

Rules:
- Answer the question directly and concisely using ONLY the provided emails.
- Cite the emails you use inline with bracketed numbers like [1], [3] that match the email indices.
- When relevant, mention the sender and date in prose.
- For files you are given the parts that match best, with […] where text was left out.
- If the provided emails, files and events do not contain the answer, say so plainly. Do not invent details.
- Use the current date you are given to work out words like today, tomorrow and this week.
- You only see events from about a week ago to a month ahead, plus close matches. If a question reaches further, say the calendar part may be incomplete.
- Be specific. Synthesize across multiple emails when useful.
- Format simply: short paragraphs, "-" bullet lists and **bold** only. No headings, tables or links.`;

function buildContext(
  emails: Awaited<ReturnType<typeof semanticSearch>>,
): string {
  return emails
    .map((e, i) => {
      const date = e.receivedAt.toISOString().slice(0, 10);
      const body = safeText(e.bodyText ?? e.snippet ?? "", 1500);
      if (e.provider === "DRIVE" || e.provider === "UPLOAD") {
        return [
          `[${i + 1}] (FILE)`,
          `File: ${e.subject ?? "Untitled file"}`,
          `Date: ${date}`,
          `Text: ${safeText(e.bodyText ?? "", 6500)}`,
        ].join("\n");
      }
      if (e.provider === "CALENDAR") {
        // The text says when it is in the person's own time zone. A UTC date here
        // would put evening events on the wrong day.
        return [
          `[${i + 1}] (CALENDAR)`,
          `Event: ${e.subject ?? "(untitled event)"}`,
          safeText(e.bodyText ?? e.snippet ?? "", 500),
        ].join("\n");
      }
      const from = e.fromName
        ? `${e.fromName} <${e.fromEmail ?? ""}>`
        : e.fromEmail ?? "unknown";
      return [
        `[${i + 1}] (${e.provider})`,
        `From: ${from}`,
        `Date: ${date}`,
        `Subject: ${e.subject ?? "(no subject)"}`,
        `Body: ${body}`,
      ].join("\n");
    })
    .join("\n\n---\n\n");
}

/** The person's date and time, so that "tomorrow" means their tomorrow. */
function currentTime(timeZone: unknown, now = new Date()): string {
  const words = (zone: string) =>
    `${new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeStyle: "short", timeZone: zone }).format(now)} (${zone})`;
  try {
    return words(typeof timeZone === "string" && timeZone ? timeZone : "UTC");
  } catch {
    return words("UTC"); // Not a real time zone.
  }
}

export async function POST(req: NextRequest) {
  let userId: string;
  try {
    userId = await requireUserId();
  } catch {
    return Response.json({ error: "Please sign in again." }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as {
    query?: unknown;
    timeZone?: unknown;
  } | null;
  const query = parseQuery(body?.query);
  if (!query) {
    return Response.json(
      { error: `Ask a question of up to ${MAX_QUERY_LENGTH} characters.` },
      { status: 400 },
    );
  }

  const waitSeconds = await takeSearchSlot(userId);
  if (waitSeconds > 0) {
    return Response.json(
      { error: limitMessage(waitSeconds) },
      { status: 429, headers: { "Retry-After": String(waitSeconds) } },
    );
  }

  const [matches, nearby] = await Promise.all([
    semanticSearch(userId, query, 20),
    asksAboutSchedule(query) ? eventsAround(userId) : [],
    recordSearch(userId, query).catch((e) => {
      console.error("Could not record the search:", e);
    }),
  ]);

  const found = new Set(matches.map((match) => match.id));
  const results = [...matches, ...nearby.filter((event) => !found.has(event.id))];

  const citations: SearchCitation[] = results.map((e) => ({
    id: e.id,
    provider: e.provider,
    fromName: e.fromName,
    fromEmail: e.fromEmail,
    subject: e.subject,
    receivedAt: e.receivedAt.toISOString(),
    similarity: Number(e.similarity),
  }));

  const encoder = new TextEncoder();
  // Set when the reader goes away, e.g. the user clears the search.
  const abort = new AbortController();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: unknown) => {
        if (abort.signal.aborted) return;
        controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      };

      // 1. Emit the sources up front so the UI can render citations immediately.
      send({ type: "sources", sources: citations });

      if (results.length === 0) {
        send({
          type: "delta",
          text: "I couldn't find any emails or files related to that. Try connecting an account, adding a file, or checking for new mail first.",
        });
        send({ type: "done" });
        controller.close();
        return;
      }

      try {
        const claude = anthropic().messages.stream(
          {
            model: CLAUDE_MODEL,
            max_tokens: MAX_TOKENS,
            output_config: { effort: "low" },
            system: SYSTEM_PROMPT,
            messages: [
              {
                role: "user",
                content: `Now: ${currentTime(body?.timeZone)}\n\nQuestion: ${query}\n\nRetrieved sources:\n\n${buildContext(results)}`,
              },
            ],
          },
          { signal: abort.signal },
        );

        claude.on("text", (text) => {
          send({ type: "delta", text });
        });

        const message = await claude.finalMessage();
        const answered = message.content.some(
          (block) => block.type === "text" && block.text.trim().length > 0,
        );
        if (message.stop_reason === "refusal") {
          send({ type: "error", message: "The model declined to answer this question." });
        } else if (!answered) {
          console.error("Claude returned no answer:", message.stop_reason);
          send({ type: "error", message: "The model failed to respond." });
        } else {
          if (message.stop_reason === "max_tokens") {
            send({ type: "delta", text: "\n\n(This answer was cut short.)" });
          }
          send({ type: "done" });
        }
      } catch (e) {
        if (abort.signal.aborted) return;
        console.error("Claude stream failed:", e);
        send({ type: "error", message: "The model failed to respond." });
      } finally {
        if (!abort.signal.aborted) controller.close();
      }
    },
    cancel() {
      abort.abort();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
