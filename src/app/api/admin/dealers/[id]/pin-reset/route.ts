import { z } from "zod";
import { ROLES } from "@/server/auth/roles";
import { requireAdmin } from "@/server/auth/session";
import { wrap } from "@/server/http/handler";
import { startDealerPinReset } from "@/server/services/admin-dealers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Params = z.object({ id: z.string().regex(/^DLR-\d{3,6}$/, "invalid dealer id") });

/** POST /api/admin/dealers/[id]/pin-reset → { code, msisdn, smsSent }: shown once, valid 24 h, audited */
export const POST = wrap<{ id: string }>(async (_req, { params }) => {
  const auth = await requireAdmin(ROLES.dealers);
  return startDealerPinReset(Params.parse(params).id, auth);
});
