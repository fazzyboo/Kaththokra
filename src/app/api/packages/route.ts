import { NextResponse } from "next/server";
import { wrap } from "@/server/http/handler";
import { listPackages } from "@/server/services/packages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/packages → PackageRow[] (visible ones, in order). Public. */
export const GET = wrap(async () => NextResponse.json(await listPackages({ visibleOnly: true }), { headers: { "cache-control": "no-store" } }));
