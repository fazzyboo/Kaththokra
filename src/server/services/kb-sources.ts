import "server-only";
import { Binary } from "mongodb";
import { z } from "zod";
import { KB_FILE_MAX_BYTES, KB_TEXT_MAX_CHARS } from "@/lib/rag-types";
import type { KbSourceDetail, KbSourceRow } from "@/lib/rag-types";
import type { CropId } from "@/lib/types";
import type { AdminAuth } from "../auth/session";
import { col } from "../db/collections";
import type { KbSourceDoc } from "../db/types";
import { AppError, badRequest, conflict, notFound } from "../http/errors";
import { newKbSourceId, retryOnDuplicate } from "../lib/ids";
import { log } from "../lib/log";
import { embedModel, embedPassages } from "../rag/embed";
import { detectKind, extractText } from "../rag/extract";
import { chunkText, cleanText } from "../rag/text";
import { audit } from "./audit";

/*
  Knowledge sources: files, texts and images the AI assistant answers from.
  add → status "processing" → processSource() (run after the response) extracts the text,
  splits it, embeds the chunks → "ready". Chunks are written under a new `rev` and the source
  switches to it last, so the old version keeps answering until the new one is complete.
*/

export const SourceParams = z.object({ id: z.string().regex(/^ks-[0-9a-f]{12}$/, "invalid source id") });

/** A source still "processing" after this long was cut off (restart, time limit). */
const STUCK_MS = 6 * 60_000;

type RowDoc = Omit<KbSourceDoc, "text" | "file">;

function toRow(s: RowDoc): KbSourceRow {
  const stuck = s.status === "processing" && Date.now() - s.updatedAt.getTime() > STUCK_MS;
  const error = stuck ? "Processing stopped before it finished. Try again." : s.error;
  return {
    id: s._id,
    title: s.title,
    kind: s.kind,
    crop: s.crop,
    status: stuck ? "failed" : s.status,
    ...(error ? { error } : {}),
    enabled: s.enabled,
    stale: s.status === "ready" && s.embedModel !== embedModel(),
    chunks: s.chunks,
    chars: s.chars,
    ...(s.fileName ? { fileName: s.fileName, fileBytes: s.fileBytes } : {}),
    by: s.by,
    updatedAt: s.updatedAt.toISOString(),
  };
}

const LIST = { projection: { text: 0, file: 0 } } as const;

export async function listSources(): Promise<KbSourceRow[]> {
  const kbSources = await col("kbSources");
  return (await kbSources.find({}, LIST).sort({ createdAt: -1 }).toArray()).map(toRow);
}

export async function getSource(id: string): Promise<KbSourceDetail> {
  const kbSources = await col("kbSources");
  const s = await kbSources.findOne({ _id: id }, { projection: { file: 0 } });
  if (!s) throw notFound("Source not found");
  return { ...toRow(s), text: s.text };
}

export async function getSourceFile(id: string): Promise<{ bytes: Buffer; mime: string; fileName: string }> {
  const kbSources = await col("kbSources");
  const s = await kbSources.findOne({ _id: id }, { projection: { file: 1, mime: 1, fileName: 1 } });
  if (!s?.file || !s.mime) throw notFound("This source has no file");
  return { bytes: Buffer.from(s.file.buffer), mime: s.mime, fileName: s.fileName ?? "file" };
}

export type AddSourceInput = { title: string; crop: CropId | null } & ({ text: string } | { file: Buffer; fileName: string });

export async function addSource(input: AddSourceInput, auth: AdminAuth): Promise<KbSourceRow> {
  const now = new Date();
  const base = {
    title: input.title,
    crop: input.crop,
    status: "processing" as const,
    enabled: true,
    rev: 0,
    chunks: 0,
    chars: 0,
    by: auth.admin.name,
    createdAt: now,
    updatedAt: now,
  };
  let doc: Omit<KbSourceDoc, "_id">;
  if ("text" in input) {
    const text = cleanText(input.text);
    if (!text) throw badRequest("The text is empty");
    doc = { ...base, kind: "text", text };
  } else {
    if (!input.file.length) throw badRequest("The file is empty");
    if (input.file.length > KB_FILE_MAX_BYTES) throw new AppError("BAD_REQUEST", "Files must be 4 MB or smaller", 413);
    const { kind, mime } = detectKind(input.file, input.fileName);
    doc = { ...base, kind, mime, text: "", fileName: input.fileName.slice(0, 200), fileBytes: input.file.length, file: new Binary(input.file) };
  }
  const kbSources = await col("kbSources");
  const { id } = await retryOnDuplicate(newKbSourceId, (id) => kbSources.insertOne({ _id: id, ...doc }));
  await audit(auth.admin._id, "kb.source.add", "kbSource", id, { title: doc.title, kind: doc.kind });
  return toRow({ _id: id, ...doc });
}

/** Extract (files not read yet), chunk, embed. Never throws: the outcome is written to the source. */
export async function processSource(id: string): Promise<void> {
  const kbSources = await col("kbSources");
  const kbChunks = await col("kbChunks");
  const started = Date.now();
  try {
    const s = await kbSources.findOne({ _id: id, status: "processing" });
    if (!s) return;
    let text = s.text;
    if (!text && s.file) {
      text = await extractText(s.kind, s.mime!, Buffer.from(s.file.buffer), s.title);
      // Saved before embedding, so a retry after an embedding failure doesn't read the file again.
      if (text) await kbSources.updateOne({ _id: id }, { $set: { text: text.slice(0, KB_TEXT_MAX_CHARS), updatedAt: new Date() } });
    }
    if (!text) throw badRequest("No text found in this file");
    if (text.length > KB_TEXT_MAX_CHARS) throw badRequest("Too much text in one source. Split it into smaller files.");

    const chunks = chunkText(text);
    const vectors = await embedPassages(s.title, chunks);
    const rev = s.rev + 1;
    await kbChunks.deleteMany({ sourceId: id, rev: { $ne: s.rev } }); // leftovers of a run that was cut off
    await kbChunks.insertMany(chunks.map((t, n) => ({ sourceId: id, rev, n, text: t, embedding: Binary.fromFloat32Array(vectors[n]) })));
    const r = await kbSources.updateOne(
      { _id: id, rev: s.rev, status: "processing" },
      { $set: { status: "ready", rev, chunks: chunks.length, chars: text.length, embedModel: embedModel(), updatedAt: new Date() }, $unset: { error: "" } },
    );
    // Deleted while processing: drop our chunks. Otherwise drop the previous version's.
    await kbChunks.deleteMany(r.matchedCount ? { sourceId: id, rev: { $ne: rev } } : { sourceId: id, rev });
    log.info("kb.source_ready", { id, kind: s.kind, chunks: chunks.length, ms: Date.now() - started });
  } catch (err) {
    log.warn("kb.source_failed", { id, ms: Date.now() - started, err });
    const error = err instanceof AppError ? err.message : "The AI service could not process this source. Try again in a minute.";
    await kbSources.updateOne({ _id: id, status: "processing" }, { $set: { status: "failed", error, updatedAt: new Date() } }).catch(() => undefined);
  }
}

export type SourcePatch = { title?: string; crop?: CropId | null; enabled?: boolean; text?: string };

/** Returns `reprocess: true` when the caller must run processSource() again. */
export async function updateSource(id: string, patch: SourcePatch, auth: AdminAuth): Promise<{ row: KbSourceRow; reprocess: boolean }> {
  const kbSources = await col("kbSources");
  const cur = await kbSources.findOne({ _id: id }, { projection: { file: 0 } });
  if (!cur) throw notFound("Source not found");
  const text = patch.text === undefined ? undefined : cleanText(patch.text);
  if (text === "") throw badRequest("The text is empty");
  // The title is part of what is embedded.
  const reprocess = (text !== undefined && text !== cur.text) || (patch.title !== undefined && patch.title !== cur.title);
  if (reprocess && toRow(cur).status === "processing") throw conflict("This source is still being processed");

  const doc = await kbSources.findOneAndUpdate(
    { _id: id },
    { $set: { ...patch, ...(text !== undefined ? { text } : {}), ...(reprocess ? { status: "processing" as const } : {}), updatedAt: new Date() } },
    { returnDocument: "after", projection: { text: 0, file: 0 } },
  );
  if (!doc) throw notFound("Source not found");
  await audit(auth.admin._id, "kb.source.update", "kbSource", id, { fields: Object.keys(patch) });
  return { row: toRow(doc as RowDoc), reprocess };
}

/** Failed, cut-off or stale source: process it again. */
export async function restartSource(id: string, auth: AdminAuth): Promise<KbSourceRow> {
  const kbSources = await col("kbSources");
  const doc = await kbSources.findOneAndUpdate(
    { _id: id, $or: [{ status: { $ne: "processing" } }, { updatedAt: { $lt: new Date(Date.now() - STUCK_MS) } }] },
    { $set: { status: "processing", updatedAt: new Date() }, $unset: { error: "" } },
    { returnDocument: "after", projection: { text: 0, file: 0 } },
  );
  if (!doc) {
    if (await kbSources.findOne({ _id: id }, { projection: { _id: 1 } })) throw conflict("This source is still being processed");
    throw notFound("Source not found");
  }
  await audit(auth.admin._id, "kb.source.reprocess", "kbSource", id);
  return toRow(doc as RowDoc);
}

export async function deleteSource(id: string, auth: AdminAuth): Promise<void> {
  const kbSources = await col("kbSources");
  const doc = await kbSources.findOneAndDelete({ _id: id }, { projection: { title: 1 } });
  if (!doc) throw notFound("Source not found");
  await (await col("kbChunks")).deleteMany({ sourceId: id });
  await audit(auth.admin._id, "kb.source.delete", "kbSource", id, { title: doc.title });
}
