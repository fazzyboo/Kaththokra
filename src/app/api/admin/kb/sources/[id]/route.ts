import { NextResponse, after } from "next/server";
import { z } from "zod";
import { KB_TEXT_MAX_CHARS } from "@/lib/rag-types";
import { ROLES } from "@/server/auth/roles";
import { requireAdmin } from "@/server/auth/session";
import { readJson, wrap } from "@/server/http/handler";
import { SourceParams, deleteSource, getSource, processSource, updateSource } from "@/server/services/kb-sources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const Body = z
  .object({
    title: z.string().trim().min(2).max(200),
    crop: z.enum(["rice", "potato", "tomato"]).nullable(),
    enabled: z.boolean(),
    text: z.string().max(KB_TEXT_MAX_CHARS),
  })
  .partial()
  .strict()
  .refine((b) => Object.keys(b).length > 0, "nothing to change");

/** GET /api/admin/kb/sources/[id] → KbSourceDetail (with the extracted text) */
export const GET = wrap<{ id: string }>(async (_req, { params }) => {
  await requireAdmin(ROLES.kb);
  return NextResponse.json(await getSource(SourceParams.parse(params).id), { headers: { "cache-control": "no-store" } });
});

/** PATCH /api/admin/kb/sources/[id] { title?, crop?, enabled?, text? } → KbSourceRow; new text or title is indexed again */
export const PATCH = wrap<{ id: string }>(async (req, { params }) => {
  const auth = await requireAdmin(ROLES.kb);
  const { id } = SourceParams.parse(params);
  const { row, reprocess } = await updateSource(id, await readJson(req, Body), auth);
  if (reprocess) after(() => processSource(id));
  return row;
});

/** DELETE /api/admin/kb/sources/[id] → { ok: true } */
export const DELETE = wrap<{ id: string }>(async (_req, { params }) => {
  const auth = await requireAdmin(ROLES.kb);
  await deleteSource(SourceParams.parse(params).id, auth);
  return { ok: true };
});
