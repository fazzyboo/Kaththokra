import { NextResponse } from "next/server";
import { z } from "zod";
import { requireFarmer } from "@/server/auth/session";
import { readJson, wrap } from "@/server/http/handler";
import { profileFields } from "@/server/http/profile-fields";
import { toMe, updateProfile } from "@/server/services/identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };

/** GET /api/me → { msisdnMasked, msisdnLast4, msisdnLocal, fullName, email, profileComplete } or 401 */
export const GET = wrap(async () => {
  const { user } = await requireFarmer();
  return NextResponse.json(toMe(user), { headers: NO_STORE });
});

const Body = z.object(profileFields);

/** PATCH /api/me { fullName, email? } → same shape as GET. email "" clears it. 10/hour per session.
 *  409 KYC_REQUIRED until sign-up is finished with POST /api/me/kyc. */
export const PATCH = wrap(async (req) => {
  const auth = await requireFarmer();
  const patch = await readJson(req, Body);
  return NextResponse.json(await updateProfile(auth, patch), { headers: NO_STORE });
});
