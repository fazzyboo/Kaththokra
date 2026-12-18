import "server-only";
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { createSession } from "../auth/session";
import { cols } from "../db/collections";
import type { UserDoc } from "../db/types";
import { sessionPepper } from "../env";
import { AppError, badRequest } from "../http/errors";
import { newUserId } from "../lib/ids";
import { log } from "../lib/log";
import { maskMsisdn, normalizeMsisdn } from "../lib/msisdn";
import { enforceRateLimit } from "../lib/ratelimit";
import { isProfileComplete, type SignInResult } from "./identity";

/*
  Farmer sign-in / sign-up with Banglalink number + 4-digit PIN (interim, instead of SMS OTP:
  Applink's otp/request subscribes the number, so it can't be used for every sign-in).
  The number is NOT proven: anyone can create an account for a number nobody has claimed yet.
  A 4-digit PIN has 10 000 values, so attempts are capped per number and per IP.
*/

export const PIN_LENGTH = 4;
const BCRYPT_COST = 10;
/** Sign-in attempts per number per 15 min (right or wrong). */
const PER_NUMBER = 5;
/** Sign-in / sign-up attempts per IP per 15 min. */
const PER_IP = 30;
const WINDOW_S = 15 * 60;

const numberKey = (msisdn: string) => createHash("sha256").update(msisdn).digest("hex").slice(0, 20);
const peppered = (pin: string) => `${sessionPepper()}:${pin}`;
export const hashPin = (pin: string) => bcrypt.hash(peppered(pin), BCRYPT_COST);

/** Throws 401 WRONG_PIN { attemptsLeft }, or 429 after 5 tries in 15 min. `scope` keeps farmer and dealer counts apart. */
export async function checkPin(scope: string, msisdn: string, pin: string, pinHash: string | undefined, noAccount: string): Promise<void> {
  const limit = await enforceRateLimit(`${scope}:n:${numberKey(msisdn)}`, PER_NUMBER, WINDOW_S);
  if (!pinHash) throw new AppError("NO_ACCOUNT", noAccount, 404);
  if (await bcrypt.compare(peppered(pin), pinHash)) return;
  const attemptsLeft = Math.max(0, PER_NUMBER - limit.count);
  log.info(`${scope}.wrong`, { msisdn: maskMsisdn(msisdn), attemptsLeft });
  throw new AppError("WRONG_PIN", "Wrong PIN", 401, { attemptsLeft });
}

/** Sign-in and sign-up tries per IP, farmers and dealers together. */
export const limitPinIp = (ip: string) => enforceRateLimit(`pin:ip:${ip}`, PER_IP, WINDOW_S);

export function parseNumberAndPin(rawMsisdn: string, pin?: string): string {
  const msisdn = normalizeMsisdn(rawMsisdn);
  if (!msisdn) throw badRequest("Enter a Banglalink number (019 or 014)");
  if (pin !== undefined && !new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin)) throw badRequest(`PIN must be ${PIN_LENGTH} digits`);
  return msisdn;
}

/** POST /api/auth/pin/check: does this number have an account with a PIN? (sign in vs sign up) */
export async function checkNumber(rawMsisdn: string, ip: string): Promise<{ exists: boolean }> {
  const msisdn = parseNumberAndPin(rawMsisdn);
  await enforceRateLimit(`pin:check:ip:${ip}`, 60, WINDOW_S);
  const { users } = await cols();
  const user = await users.findOne({ msisdn }, { projection: { pinHash: 1 } });
  return { exists: !!user?.pinHash };
}

/** POST /api/auth/pin { msisdn, pin, mode } → SignInResult + 90-day farmer cookie. */
export async function pinAuth(rawMsisdn: string, pin: string, mode: "signin" | "signup", ip: string): Promise<SignInResult> {
  const msisdn = parseNumberAndPin(rawMsisdn, pin);
  await limitPinIp(ip);
  const { users } = await cols();

  if (mode === "signin") {
    const user = await users.findOne({ msisdn });
    await checkPin("pin", msisdn, pin, user?.pinHash, "No account for this number. Create one.");
    await users.updateOne({ _id: user!._id }, { $set: { verifiedAt: new Date() } });
    return start(user!, false);
  }

  // Sign-up. Users from the OTP era have no PIN yet: they set one here.
  const pinHash = await hashPin(pin);
  const now = new Date();
  try {
    const user = await users.findOneAndUpdate(
      { msisdn, pinHash: { $exists: false } },
      {
        $set: { pinHash, verifiedAt: now },
        $setOnInsert: { _id: newUserId(), msisdn, msisdnMasked: maskMsisdn(msisdn), lang: "bn" as const, createdAt: now },
      },
      { upsert: true, returnDocument: "after" },
    );
    return start(user!, user!.createdAt.getTime() === now.getTime());
  } catch (err) {
    // Unique index on msisdn: the number already has an account with a PIN.
    if ((err as { code?: unknown }).code === 11000) throw new AppError("ACCOUNT_EXISTS", "This number already has an account. Sign in.", 409);
    throw err;
  }
}

async function start(user: UserDoc, isNewUser: boolean): Promise<SignInResult> {
  await createSession("farmer", user._id);
  log.info("pin.signed_in", { msisdn: user.msisdnMasked, userId: user._id, isNewUser });
  return { msisdnMasked: user.msisdnMasked, isNewUser, profileComplete: isProfileComplete(user) };
}
