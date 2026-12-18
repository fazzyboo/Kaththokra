import { z } from "zod";
import { clientIp, readJson, wrap } from "@/server/http/handler";
import { dealerSignIn } from "@/server/services/dealer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ msisdn: z.string().min(10).max(20), pin: z.string().regex(/^\d{4}$/, "PIN must be 4 digits") });

/**
 * POST /api/dealer/signin { msisdn, pin } → DealerSession + kk_d cookie (30 d).
 * 401 WRONG_PIN { attemptsLeft } · 403 paused · 404 NO_ACCOUNT · 429 RATE_LIMITED
 */
export const POST = wrap(async (req) => {
  const { msisdn, pin } = await readJson(req, Body);
  return dealerSignIn(msisdn, pin, clientIp(req));
});
