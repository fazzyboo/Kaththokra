import { NextResponse } from "next/server";
import { requireDealerSession } from "@/server/auth/session";
import { wrap } from "@/server/http/handler";
import { toDealerSession } from "@/server/services/dealer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/dealer/me → DealerSession (status "pending" until an admin approves) / 401 / 403 (paused) */
export const GET = wrap(async () => {
  const { dealer } = await requireDealerSession();
  return NextResponse.json(toDealerSession(dealer), { headers: { "cache-control": "no-store" } });
});
