import OpenAI from "openai";
import { serverEnv } from "@/lib/env";
import { truncateUtf8 } from "@/lib/text";

export const EMBEDDING_MODEL = "text-embedding-3-small";
export const EMBEDDING_DIMS = 1536;

let client: OpenAI | null = null;
function openai(): OpenAI {
  if (!client) client = new OpenAI({ apiKey: serverEnv.openaiApiKey() });
  return client;
}

/** Embed a single string (used for search queries). */
export async function embedText(text: string): Promise<number[]> {
  const [vector] = await embedBatch([text]);
  return vector;
}

// OpenAI allows 8,192 tokens per input and 300,000 per request. A token is at
// least one byte, so limiting bytes keeps us under both in any language.
const MAX_INPUT_BYTES = 8000;
const CHUNK = 36;

/** Embed many strings, in order. */
export async function embedBatch(texts: string[]): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += CHUNK) {
    const inputs = texts
      .slice(i, i + CHUNK)
      .map((t) => truncateUtf8(t || " ", MAX_INPUT_BYTES));
    const res = await openai().embeddings.create({
      model: EMBEDDING_MODEL,
      input: inputs,
    });
    for (const item of res.data) out.push(item.embedding);
  }
  return out;
}

/** Format a JS number[] as a pgvector literal: "[0.1,0.2,...]". */
export function toVectorLiteral(vector: number[]): string {
  return `[${vector.join(",")}]`;
}
