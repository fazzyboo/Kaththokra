import { NextResponse } from "next/server";
import { z } from "zod";
import { cleanNid, isNidFormat, isValidDob, nidMatchesDob } from "@/lib/nid";
import { requireFarmer } from "@/server/auth/session";
import { clientIp, readJson, wrap } from "@/server/http/handler";
import { profileFields } from "@/server/http/profile-fields";
import { submitKyc } from "@/server/services/kyc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z
  .object({
    ...profileFields,
    nid: z.string().max(40).transform(cleanNid).refine(isNidFormat, "must be 10, 13 or 17 digits"),
    dob: z.string().refine((v) => isValidDob(v), "invalid birth date"),
    consent: z.literal(true),
  })
  .refine((b) => nidMatchesDob(b.nid, b.dob), { path: ["dob"], message: "birth year doesn't match the NID" });

/**
 * POST /api/me/kyc { fullName, email?, nid, dob: "YYYY-MM-DD", consent: true } → same shape as GET /api/me.
 * Last step of sign-up. 409 NID_TAKEN · 409 CONFLICT (already submitted) · 429 RATE_LIMITED.
 */
export const POST = wrap(async (req) => {
  const auth = await requireFarmer();
  const { fullName, email, nid, dob } = await readJson(req, Body);
  const me = await submitKyc(auth, { fullName, email, nid, dob }, clientIp(req));
  return NextResponse.json(me, { headers: { "cache-control": "no-store" } });
});
