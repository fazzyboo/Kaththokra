import { after } from "next/server";
import { ROLES } from "@/server/auth/roles";
import { requireAdmin } from "@/server/auth/session";
import { wrap } from "@/server/http/handler";
import { SourceParams, processSource, restartSource } from "@/server/services/kb-sources";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** POST /api/admin/kb/sources/[id]/reprocess → KbSourceRow (processing) */
export const POST = wrap<{ id: string }>(async (_req, { params }) => {
  const auth = await requireAdmin(ROLES.kb);
  const { id } = SourceParams.parse(params);
  const row = await restartSource(id, auth);
  after(() => processSource(id));
  return row;
});
