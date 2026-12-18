import { z } from "zod";
import { clientIp, readJson, wrap } from "@/server/http/handler";
import { checkNumber } from "@/server/services/pin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ msisdn: z.string().min(10).max(20) });

/** POST /api/auth/pin/check { msisdn } → { exists }: sign in (true) or create an account (false). */
export const POST = wrap(async (req) => {
  const { msisdn } = await readJson(req, Body);
  return checkNumber(msisdn, clientIp(req));
});
