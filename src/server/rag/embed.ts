import "server-only";
import { createHash } from "node:crypto";
import { getEnv } from "../env";
import { geminiClient } from "../gemini/client";
import { normalize } from "./text";

/*
  Text → vector. Vectors of different models can't be compared, so every source stores the
  model it was indexed with; changing EMBED_MODEL means reprocessing the sources.
*/

const EMBED_MODEL = "gemini-embedding-2";
const MOCK_EMBED_MODEL = "mock-embedding";
const DIMS = 768;
const BATCH = 50;

export const embedModel = () => (getEnv().GEMINI_MODE === "mock" ? MOCK_EMBED_MODEL : EMBED_MODEL);

/** Mock mode: hashed bag of words, so texts sharing words still match each other. */
function mockEmbed(text: string): Float32Array {
  const v = new Float32Array(DIMS);
  for (const w of text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? []) {
    v[createHash("md5").update(w).digest().readUInt16BE(0) % DIMS] += 1;
  }
  return normalize(v);
}

async function embed(texts: string[]): Promise<Float32Array[]> {
  const env = getEnv();
  if (env.GEMINI_MODE === "mock") return texts.map(mockEmbed);
  const ai = geminiClient(env.GEMINI_API_KEY!);
  const out: Float32Array[] = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const batch = texts.slice(i, i + BATCH);
    const res = await ai.models.embedContent({
      model: EMBED_MODEL,
      // One Content per text: plain strings would be merged into a single embedding.
      contents: batch.map((text) => ({ parts: [{ text }] })),
      config: { outputDimensionality: DIMS, abortSignal: AbortSignal.timeout(30_000) },
    });
    const vectors = res.embeddings ?? [];
    if (vectors.length !== batch.length) throw new Error(`Expected ${batch.length} embeddings, got ${vectors.length}`);
    for (const e of vectors) out.push(normalize(e.values ?? []));
  }
  return out;
}

export const embedPassages = (title: string, chunks: string[]) => embed(chunks.map((c) => `title: ${title} | text: ${c}`));

export async function embedQuery(query: string): Promise<Float32Array> {
  return (await embed([`task: question answering | query: ${query}`]))[0];
}
