import "server-only";
import { col } from "../db/collections";
import { embedModel, embedQuery } from "./embed";
import { dot } from "./text";

/*
  Finds the passages closest to a question. The vectors of all enabled sources are kept in
  memory and compared one by one, which takes a few milliseconds for several thousand chunks
  (about 3 KB each). Past roughly 10,000 chunks, move this to Atlas Vector Search.
  A chunk set never changes for a given source + rev, so the cache only checks which sources
  are live: switching one off or deleting it takes effect with the next question.
*/

type Chunk = { text: string; vector: Float32Array };
type Cached = { rev: number; chunks: Chunk[] };
const g = globalThis as typeof globalThis & { __kkRag?: Map<string, Cached> };
const cache: Map<string, Cached> = (g.__kkRag ??= new Map());

export type Passage = { sourceId: string; title: string; text: string; score: number };

export async function retrieve(query: string, opts: { limit: number; minScore: number }): Promise<Passage[]> {
  const kbSources = await col("kbSources");
  const live = await kbSources
    .find({ enabled: true, status: "ready", embedModel: embedModel() }, { projection: { title: 1, rev: 1 } })
    .toArray();
  const ids = new Set(live.map((s) => s._id));
  for (const id of cache.keys()) if (!ids.has(id)) cache.delete(id);
  if (!live.length) return [];

  const missing = live.filter((s) => cache.get(s._id)?.rev !== s.rev);
  if (missing.length) {
    const kbChunks = await col("kbChunks");
    const loaded = new Map<string, Cached>(missing.map((s) => [s._id, { rev: s.rev, chunks: [] }]));
    for await (const c of kbChunks.find({ $or: missing.map((s) => ({ sourceId: s._id, rev: s.rev })) })) {
      loaded.get(c.sourceId)?.chunks.push({ text: c.text, vector: c.embedding.toFloat32Array() });
    }
    for (const [id, v] of loaded) cache.set(id, v);
  }

  const q = await embedQuery(query);
  return live
    .flatMap((s) => (cache.get(s._id)?.chunks ?? []).map((c) => ({ sourceId: s._id, title: s.title, text: c.text, score: dot(q, c.vector) })))
    .filter((p) => p.score >= opts.minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.limit);
}
