import "server-only";
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";
import { kycKey } from "../env";

/*
  NID and birth date at rest: AES-256-GCM, bound to the user id (a value copied to another
  user's row won't decrypt). nidHash is a keyed hash, used only to find duplicates: NIDs are
  guessable, so a plain hash could be reversed. Losing KYC_KEY makes the data unreadable.
*/

const derive = (use: string) => Buffer.from(hkdfSync("sha256", kycKey(), "", `kaththokra-kyc:${use}`, 32));

/** → "v1.<iv>.<tag>.<ciphertext>" (base64url) */
export function encryptKyc(plain: string, userId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", derive("encrypt"), iv).setAAD(Buffer.from(userId));
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", ...[iv, cipher.getAuthTag(), data].map((b) => b.toString("base64url"))].join(".");
}

/** For the future NID lookup. Throws if the key, the user id or the data doesn't match. */
export function decryptKyc(value: string, userId: string): string {
  const [version, iv, tag, data] = value.split(".");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Unknown KYC ciphertext format");
  const decipher = createDecipheriv("aes-256-gcm", derive("encrypt"), Buffer.from(iv, "base64url"), { authTagLength: 16 })
    .setAAD(Buffer.from(userId))
    .setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}

export const hashNid = (canonicalNid: string) => createHmac("sha256", derive("nid-hash")).update(canonicalNid).digest("hex");
