import { NextResponse } from "next/server";
import { ROLES } from "@/server/auth/roles";
import { requireAdmin } from "@/server/auth/session";
import { readJson, wrap } from "@/server/http/handler";
import { PackageBody, addPackage, listPackages } from "@/server/services/packages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/admin/packages → PackageRow[], hidden ones too */
export const GET = wrap(async () => {
  await requireAdmin(ROLES.packages);
  return NextResponse.json(await listPackages({ visibleOnly: false }), { headers: { "cache-control": "no-store" } });
});

/** POST /api/admin/packages PackageInput → PackageRow */
export const POST = wrap(async (req) => {
  const auth = await requireAdmin(ROLES.packages);
  return NextResponse.json(await addPackage(await readJson(req, PackageBody), auth), { status: 201 });
});
