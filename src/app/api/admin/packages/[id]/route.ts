import { ROLES } from "@/server/auth/roles";
import { requireAdmin } from "@/server/auth/session";
import { readJson, wrap } from "@/server/http/handler";
import { PackageBody, PackageParams, deletePackage, updatePackage } from "@/server/services/packages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** PUT /api/admin/packages/[id] PackageInput → PackageRow */
export const PUT = wrap<{ id: string }>(async (req, { params }) => {
  const auth = await requireAdmin(ROLES.packages);
  const { id } = PackageParams.parse(params);
  return updatePackage(id, await readJson(req, PackageBody), auth);
});

/** DELETE /api/admin/packages/[id] → { ok: true } */
export const DELETE = wrap<{ id: string }>(async (_req, { params }) => {
  const auth = await requireAdmin(ROLES.packages);
  await deletePackage(PackageParams.parse(params).id, auth);
  return { ok: true };
});
