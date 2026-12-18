import "server-only";
import { createHash, createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { applink } from "../applink/client";
import { bodies } from "../applink/bodies";
import { APPLINK, ApplinkError, isOtpExpired } from "../applink/errors";
import type { ApplinkApp } from "../applink/types";
import { createSession, type FarmerAuth } from "../auth/session";
import { col, cols } from "../db/collections";
import type { OtpPurpose, OtpRequestDoc, UserDoc } from "../db/types";
import { sessionPepper } from "../env";
import { AppError, badRequest, unauthorized } from "../http/errors";
import { APPLINK_OTP_LENGTH } from "@/lib/otp";
import { newOtpRequestId, newUserId } from "../lib/ids";
import { log } from "../lib/log";
import { maskMsisdn, normalizeMsisdn } from "../lib/msisdn";
import { enforceRateLimit } from "../lib/ratelimit";
import type { Scenario } from "../lib/scenario";

/*
  Number verification with Applink's subscriber OTP (BACKEND_PLAN.md §6, §8).
  The client only ever sees our requestId ("o-…"); Applink's referenceNo stays here.
  Applink's otp/request is its subscription sign-up: for a number already subscribed it answers
  E1351. Then we make our own code, send it with sms/send and check it here (codeHash).
*/

export const OTP_TTL_MS = 5 * 60 * 1000;
export const MAX_OTP_ATTEMPTS = 3;

/** Rate-limit keys use a hash, so full numbers aren't stored in rateLimits ids. */
const numberKey = (msisdn: string) => createHash("sha256").update(msisdn).digest("hex").slice(0, 20);

/** Peppered, so a leaked otpRequests row can't be brute-forced to the 5-digit code. */
const hashCode = (requestId: string, code: string) => createHmac("sha256", sessionPepper()).update(`${requestId}:${code}`).digest("hex");

const otpSms = (code: string) => `Kaththokra code: ${code}. 5 minute por meyad sesh. Kauke ei code diben na.`;

export type RequestOtpOptions = {
  payload?: Record<string, unknown>;
  app?: ApplinkApp;
  ip: string;
  scenario?: Scenario | null;
};

export async function requestOtp(rawMsisdn: string, purpose: OtpPurpose, opts: RequestOtpOptions): Promise<{ requestId: string }> {
  const msisdn = normalizeMsisdn(rawMsisdn);
  if (!msisdn) throw badRequest("Enter a Banglalink number (019 or 014)");

  await enforceRateLimit(`otp:ip:${opts.ip}`, 10, 60 * 60);
  await enforceRateLimit(`otp:n:${numberKey(msisdn)}`, 3, 10 * 60);

  const app = opts.app ?? "farmer";
  const _id = newOtpRequestId();
  let referenceNo: string;
  let codeHash: string | undefined;
  try {
    const res = await applink("otp/request", bodies.otpRequest(msisdn), { app, scenario: opts.scenario });
    if (!res.referenceNo) throw new ApplinkError("BAD_RESPONSE", "otp/request response has no referenceNo", "otp/request");
    referenceNo = String(res.referenceNo);
  } catch (err) {
    if (!(err instanceof ApplinkError) || err.code !== APPLINK.ALREADY_REGISTERED) throw err;
    // Already subscribed: Applink won't send its OTP, but subscribers can get our SMS.
    const code = String(randomInt(0, 10 ** APPLINK_OTP_LENGTH)).padStart(APPLINK_OTP_LENGTH, "0");
    await applink("sms/send", bodies.smsSend(msisdn, otpSms(code)), { app, scenario: opts.scenario });
    referenceNo = "local";
    codeHash = hashCode(_id, code);
  }

  const now = new Date();
  const doc: OtpRequestDoc = {
    _id,
    purpose,
    msisdn,
    referenceNo,
    ...(codeHash ? { codeHash } : {}),
    attempts: 0,
    ...(opts.payload ? { payload: opts.payload } : {}),
    app,
    createdAt: now,
    expiresAt: new Date(now.getTime() + OTP_TTL_MS),
  };
  const otpRequests = await col("otpRequests");
  await otpRequests.insertOne(doc);
  log.info("otp.requested", { purpose, msisdn: maskMsisdn(msisdn), requestId: doc._id, via: codeHash ? "sms" : "applink" });
  return { requestId: doc._id };
}

const expired = () => new AppError("EXPIRED", "This code has expired. Ask for a new one.", 410);
const locked = () => new AppError("LOCKED", "Too many wrong codes. Ask for a new one.", 423);

/** isNewUser = this verify created the user doc. */
export type VerifiedOtp = { user: UserDoc; request: OtpRequestDoc; isNewUser: boolean; subscriptionStatus?: string };

/**
 * Check a code. 3 attempts per request: wrong → 400 WRONG_CODE { attemptsLeft },
 * then 423 LOCKED; past 5 min (or unknown id) → 410 EXPIRED. Success is single-use and
 * upserts the user.
 */
export async function verifyOtp(requestId: string, code: string, purpose: OtpPurpose, scenario?: Scenario | null): Promise<VerifiedOtp> {
  const otpRequests = await col("otpRequests");
  const now = new Date();

  // Claim an attempt atomically, so parallel guesses can't exceed the limit.
  const req = await otpRequests.findOneAndUpdate(
    { _id: requestId, purpose, attempts: { $lt: MAX_OTP_ATTEMPTS }, expiresAt: { $gt: now } },
    { $inc: { attempts: 1 } },
    { returnDocument: "after" },
  );
  if (!req) {
    const existing = await otpRequests.findOne({ _id: requestId, purpose });
    if (!existing || existing.expiresAt <= now) throw expired();
    throw locked();
  }

  let subscriptionStatus: string | undefined;
  if (req.codeHash) {
    const a = Buffer.from(req.codeHash, "hex");
    const b = Buffer.from(hashCode(req._id, code), "hex");
    if (!timingSafeEqual(a, b)) {
      const attemptsLeft = Math.max(0, MAX_OTP_ATTEMPTS - req.attempts);
      log.info("otp.wrong_code", { requestId, via: "sms", attemptsLeft });
      throw new AppError("WRONG_CODE", "Wrong code", 400, { attemptsLeft });
    }
    subscriptionStatus = "REGISTERED"; // otp/request said E1351 for this number
  } else try {
    const res = await applink("otp/verify", bodies.otpVerify({ referenceNo: req.referenceNo, otp: code }), { app: req.app, scenario });
    // S1000 proves the number. subscriptionStatus is Applink's subscription state (INITIAL until
    // charging succeeds, then REGISTERED, also via /subscription/notify): not a verify result.
    subscriptionStatus = res.subscriptionStatus;
    if (subscriptionStatus !== "REGISTERED") log.info("otp.subscription_not_registered", { requestId, subscriptionStatus });
  } catch (err) {
    // E1851 expired / E1855 bad reference: this request is dead, start again.
    if (err instanceof ApplinkError && isOtpExpired(err.code)) {
      await otpRequests.deleteOne({ _id: requestId });
      throw expired();
    }
    // Only E1850 is a wrong code. Other codes (E1856, configuration, transient) are not the
    // user's fault: give the attempt back and surface the error.
    if (err instanceof ApplinkError && err.code !== APPLINK.WRONG_OTP) {
      await otpRequests.updateOne({ _id: requestId, attempts: { $gt: 0 } }, { $inc: { attempts: -1 } });
      throw err;
    }
    if (err instanceof ApplinkError) {
      const attemptsLeft = Math.max(0, MAX_OTP_ATTEMPTS - req.attempts);
      log.info("otp.wrong_code", { requestId, applinkCode: err.code, attemptsLeft });
      throw new AppError("WRONG_CODE", "Wrong code", 400, { attemptsLeft });
    }
    throw err;
  }

  await otpRequests.deleteOne({ _id: requestId });
  const { user, isNewUser } = await upsertUser(req.msisdn);
  log.info("otp.verified", { purpose, msisdn: maskMsisdn(req.msisdn), userId: user._id, isNewUser });
  return { user, request: req, isNewUser, subscriptionStatus };
}

async function upsertUser(msisdn: string): Promise<{ user: UserDoc; isNewUser: boolean }> {
  const { users } = await cols();
  const now = new Date();
  const run = () =>
    users.findOneAndUpdate(
      { msisdn },
      {
        $set: { verifiedAt: now },
        $setOnInsert: { _id: newUserId(), msisdn, msisdnMasked: maskMsisdn(msisdn), lang: "bn" as const, createdAt: now },
      },
      { upsert: true, returnDocument: "after" },
    );
  // $setOnInsert only writes createdAt on insert, so createdAt === now means this call created it.
  const result = (user: UserDoc | null) => ({ user: user!, isNewUser: user!.createdAt.getTime() === now.getTime() });
  try {
    return result(await run());
  } catch (err) {
    // Two first-time verifies of the same number at once: the loser hits the unique index.
    if ((err as { code?: unknown }).code !== 11000) throw err;
    return result(await run());
  }
}

// ---------------------------------------------------------------- farmer sign-in

/** GET /api/me — the signed-in owner only (it carries the local number and email). */
export type Me = {
  msisdnMasked: string;
  msisdnLast4: string;
  msisdnLocal: string;
  fullName: string | null;
  email: string | null;
  profileComplete: boolean;
};

export const isProfileComplete = (user: UserDoc) => !!user.fullName;

export function toMe(user: UserDoc): Me {
  return {
    msisdnMasked: user.msisdnMasked,
    msisdnLast4: user.msisdn.slice(-4),
    msisdnLocal: user.msisdn.startsWith("88") ? user.msisdn.slice(2) : user.msisdn,
    fullName: user.fullName ?? null,
    email: user.email ?? null,
    profileComplete: isProfileComplete(user),
  };
}

export type SignInResult = { msisdnMasked: string; isNewUser: boolean; profileComplete: boolean };

/** POST /api/auth/otp/verify: check the code, start a 90-day farmer session. */
export async function signInFarmer(requestId: string, code: string, scenario?: Scenario | null): Promise<SignInResult> {
  const { user, isNewUser } = await verifyOtp(requestId, code, "verify", scenario);
  await createSession("farmer", user._id);
  return { msisdnMasked: user.msisdnMasked, isNewUser, profileComplete: isProfileComplete(user) };
}

// ---------------------------------------------------------------- farmer profile

/** Already validated and cleaned by the route (src/lib/profile.ts). `email: ""` clears it. */
export type ProfilePatch = { fullName: string; email?: string };

/** PATCH /api/me: save name (+ email). profileCompletedAt is set the first time only. */
export async function updateProfile(auth: FarmerAuth, patch: ProfilePatch): Promise<Me> {
  // A first-time name goes through POST /api/me/kyc, so sign-up can't skip the NID.
  if (!isProfileComplete(auth.user)) throw new AppError("KYC_REQUIRED", "Finish sign-up first", 409);
  // Keyed on the session (its _id is already a hash), 10 saves per hour.
  await enforceRateLimit(`me:patch:${auth.session._id.slice(0, 24)}`, 10, 60 * 60);

  const users = await col("users");
  const now = new Date();
  const $set: Partial<UserDoc> = { fullName: patch.fullName };
  const $unset: Partial<Record<keyof UserDoc, "">> = {};
  if (patch.email !== undefined) {
    if (patch.email) $set.email = patch.email;
    else $unset.email = "";
  }
  if (!auth.user.profileCompletedAt) $set.profileCompletedAt = now;

  const user = await users.findOneAndUpdate(
    { _id: auth.user._id },
    { $set, ...(Object.keys($unset).length ? { $unset } : {}) },
    { returnDocument: "after" },
  );
  if (!user) throw unauthorized("Verify your number first");
  log.info("profile.updated", { userId: user._id, first: !auth.user.profileCompletedAt, hasEmail: !!user.email });
  return toMe(user);
}
