import "server-only";
import { canonicalNid } from "@/lib/nid";
import type { FarmerAuth } from "../auth/session";
import { col } from "../db/collections";
import type { UserDoc } from "../db/types";
import { AppError, conflict } from "../http/errors";
import { encryptKyc, hashNid } from "../lib/kyc-crypto";
import { log } from "../lib/log";
import { enforceRateLimit } from "../lib/ratelimit";
import { toMe, type Me, type ProfilePatch } from "./identity";

/*
  Sign-up KYC: name as on the NID, NID number, birth date. Saved as PENDING: nothing here
  checks the NID against government data, so PENDING must never be shown or used as verified.
*/

/** Already validated by the route (src/lib/nid.ts, src/lib/profile.ts). */
export type KycInput = ProfilePatch & { nid: string; dob: string };

/** POST /api/me/kyc: finish sign-up. Profile and KYC are written together or not at all. */
export async function submitKyc(auth: FarmerAuth, input: KycInput, ip: string): Promise<Me> {
  await enforceRateLimit(`kyc:u:${auth.user._id}`, 10, 60 * 60);
  // NID_TAKEN reveals that an NID is in use, so cap guesses across accounts too.
  await enforceRateLimit(`kyc:ip:${ip}`, 30, 60 * 60);

  const userId = auth.user._id;
  const nid = canonicalNid(input.nid, input.dob);
  const nidHash = hashNid(nid);
  const now = new Date();
  const $set: Partial<UserDoc> = {
    fullName: input.fullName,
    ...(input.email ? { email: input.email } : {}),
    profileCompletedAt: auth.user.profileCompletedAt ?? now,
    kyc: {
      status: "PENDING",
      name: input.fullName,
      nidEnc: encryptKyc(nid, userId),
      nidHash,
      nidLast4: nid.slice(-4),
      dobEnc: encryptKyc(input.dob, userId),
      consentAt: now,
      submittedAt: now,
    },
  };

  const users = await col("users");
  let user: UserDoc | null;
  try {
    user = await users.findOneAndUpdate({ _id: userId, kyc: { $exists: false } }, { $set }, { returnDocument: "after" });
  } catch (err) {
    // kyc_nidHash_unique
    if ((err as { code?: unknown }).code === 11000) throw new AppError("NID_TAKEN", "This NID is already used by another account", 409);
    throw err;
  }
  if (!user) {
    // A retry after a lost response is fine; a different NID is not.
    const saved = await users.findOne({ _id: userId });
    if (saved?.kyc?.nidHash === nidHash) return toMe(saved);
    throw conflict("NID details were already submitted");
  }
  log.info("kyc.submitted", { userId });
  return toMe(user);
}
