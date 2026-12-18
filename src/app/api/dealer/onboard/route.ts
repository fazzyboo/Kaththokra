import { z } from "zod";
import { clientIp, readJson, wrap } from "@/server/http/handler";
import { dealerSignUp } from "@/server/services/dealer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  shopName: z.string().trim().min(2).max(60),
  upazila: z.string().min(1).max(20),
  msisdn: z.string().min(10).max(20),
  pin: z.string().regex(/^\d{4}$/, "PIN must be 4 digits"),
});

/**
 * POST /api/dealer/onboard { shopName, upazila, msisdn, pin } → DealerSession (status "pending") + kk_d cookie (30 d).
 * 403 paused · 409 ACCOUNT_EXISTS · 429 RATE_LIMITED
 */
export const POST = wrap(async (req) => dealerSignUp(await readJson(req, Body), clientIp(req)));
