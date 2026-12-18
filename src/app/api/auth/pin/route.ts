import { z } from "zod";
import { clientIp, readJson, wrap } from "@/server/http/handler";
import { pinAuth } from "@/server/services/pin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  msisdn: z.string().min(10).max(20),
  pin: z.string().regex(/^\d{4}$/, "PIN must be 4 digits"),
  mode: z.enum(["signin", "signup"]),
});

/**
 * POST /api/auth/pin { msisdn, pin, mode } → { msisdnMasked, isNewUser, profileComplete } + kk_f cookie (90 d).
 * 401 WRONG_PIN { attemptsLeft } · 404 NO_ACCOUNT · 409 ACCOUNT_EXISTS · 429 RATE_LIMITED { retryAfter }
 */
export const POST = wrap(async (req) => {
  const { msisdn, pin, mode } = await readJson(req, Body);
  return pinAuth(msisdn, pin, mode, clientIp(req));
});
