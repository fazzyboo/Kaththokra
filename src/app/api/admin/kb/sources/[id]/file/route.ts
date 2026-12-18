import { ROLES } from "@/server/auth/roles";
import { requireAdmin } from "@/server/auth/session";
import { wrap } from "@/server/http/handler";
import { SourceParams, getSourceFile } from "@/server/services/kb-sources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/admin/kb/sources/[id]/file → the original file, as a download */
export const GET = wrap<{ id: string }>(async (_req, { params }) => {
  await requireAdmin(ROLES.kb);
  const { bytes, mime, fileName } = await getSourceFile(SourceParams.parse(params).id);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": mime,
      "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      "x-content-type-options": "nosniff",
      "cache-control": "private, no-store",
    },
  });
});
