import { z } from "zod";
import { clientIp, readJson, wrap } from "@/server/http/handler";
import { dealerResetPin } from "@/server/services/dealer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  msisdn: z.string().min(10).max(20),
  code: z.string().regex(/^\d{6}$/, "code must be 6 digits"),
  pin: z.string().regex(/^\d{4}$/, "PIN must be 4 digits"),
});

/**
 * POST /api/dealer/pin-reset { msisdn, code, pin } → DealerSession + kk_d cookie (30 d); other devices are signed out.
 * 401 WRONG_PIN { attemptsLeft } (wrong code) · 403 paused · 404 no open reset · 429 RATE_LIMITED
 */
export const POST = wrap(async (req) => {
  const { msisdn, code, pin } = await readJson(req, Body);
  return dealerResetPin(msisdn, code, pin, clientIp(req));
});
