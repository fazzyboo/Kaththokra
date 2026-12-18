import { NextResponse, after } from "next/server";
import { z } from "zod";
import { KB_FILE_MAX_BYTES, KB_TEXT_MAX_CHARS } from "@/lib/rag-types";
import { ROLES } from "@/server/auth/roles";
import { requireAdmin } from "@/server/auth/session";
import { AppError, badRequest } from "@/server/http/errors";
import { wrap } from "@/server/http/handler";
import { addSource, listSources, processSource } from "@/server/services/kb-sources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Reading a long PDF runs after the response, within this limit. */
export const maxDuration = 300;

const Fields = z.object({
  title: z.string().trim().min(2).max(200),
  crop: z.enum(["", "rice", "potato", "tomato"]).transform((v) => v || null),
  text: z.string().max(KB_TEXT_MAX_CHARS).optional(),
});

/** GET /api/admin/kb/sources → KbSourceRow[] (newest first) */
export const GET = wrap(async () => {
  await requireAdmin(ROLES.kb);
  return NextResponse.json(await listSources(), { headers: { "cache-control": "no-store" } });
});

/** POST /api/admin/kb/sources — multipart: title, crop ("" = any), and either text or file → KbSourceRow (processing) */
export const POST = wrap(async (req) => {
  const auth = await requireAdmin(ROLES.kb);
  if (Number(req.headers.get("content-length") ?? 0) > KB_FILE_MAX_BYTES + 512 * 1024) throw new AppError("BAD_REQUEST", "Files must be 4 MB or smaller", 413);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw badRequest("Send multipart/form-data");
  }
  const file = form.get("file");
  const { title, crop, text } = Fields.parse({ title: form.get("title"), crop: form.get("crop") ?? "", text: form.get("text") ?? undefined });
  if (!(file instanceof File) && !text?.trim()) throw badRequest("Add a file or some text");
  const row = await addSource(
    file instanceof File ? { title, crop, file: Buffer.from(await file.arrayBuffer()), fileName: file.name } : { title, crop, text: text! },
    auth,
  );
  after(() => processSource(row.id));
  return NextResponse.json(row, { status: 201 });
});
