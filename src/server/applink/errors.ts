import "server-only";
import type { ApplinkPath } from "./types";

/*
  Thrown for any Applink outcome that is not a success, including HTTP 200 with an E… code.
  `code` is Applink's statusCode (E1308, …) or one of the transport codes below.
  The code list and classes are the official ones (docs/APPLINK_CONTRACTS.md §Status codes).
  Applink publishes no "already paid" code. E1351 "user already registered" is unpublished but
  seen live on otp/request for a number already subscribed to the app.
*/

export const APPLINK = {
  SUCCESS: "S1000",
  DEBIT_PENDING: "P1003",
  IP_NOT_ALLOWED: "E1303",
  /** Permanent charging error; the detail gives the reason (often insufficient balance). */
  CHARGING_ERROR: "E1308",
  INSUFFICIENT_BALANCE: "E1326",
  TRX_EXISTS: "E1337",
  WRONG_OTP: "E1850",
  OTP_EXPIRED: "E1851",
  BAD_REFERENCE: "E1855",
  OTP_INVALID_REQUEST: "E1856",
  /** otp/request for a number already subscribed (unpublished, seen live). */
  ALREADY_REGISTERED: "E1351",
} as const;

export const STATUS_CLASS = {
  transient: ["E1318", "E1319", "E1341", "E1601", "E1602", "E1603"],
  configuration: ["E1301", "E1303", "E1309", "E1311", "E1313", "E1315", "E1328", "E1331"],
  userState: ["E1317", "E1326", "E1342", "E1343"],
  client: ["E1308", "E1312", "E1325", "E1334", "E1335", "E1337", "E1850", "E1851", "E1855", "E1856"],
} as const;

const inClass = (cls: keyof typeof STATUS_CLASS, code: string) => (STATUS_CLASS[cls] as readonly string[]).includes(code);

/** E1308 / E1326: the subscriber can't be charged (balance or other charging refusal). */
export const isLowBalance = (code: string) => code === APPLINK.CHARGING_ERROR || code === APPLINK.INSUFFICIENT_BALANCE;

/** E1851 / E1855: the OTP (or its referenceNo) is no longer usable; start again. */
export const isOtpExpired = (code: string) => code === APPLINK.OTP_EXPIRED || code === APPLINK.BAD_REFERENCE;

/** Non-Applink failure codes. CONFIG = live mode without credentials. */
export type TransportCode = "TIMEOUT" | "NETWORK" | "BAD_RESPONSE" | "CONFIG" | `HTTP_${number}`;

export class ApplinkError extends Error {
  constructor(
    public readonly code: string,
    public readonly detail: string,
    public readonly path: ApplinkPath,
  ) {
    super(`Applink ${path} failed: ${code}${detail ? ` (${detail})` : ""}`);
    this.name = "ApplinkError";
  }

  /** No Applink statusCode: timeout, network, bad body. The outcome is unknown. */
  get isTransport(): boolean {
    return !/^[EP]\d{4}$/.test(this.code);
  }

  /** Platform-side; safe to retry later with backoff (never for a debit). */
  get isRetryable(): boolean {
    return inClass("transient", this.code);
  }

  /** Portal/credential problem: page someone, code changes won't help. */
  get isConfiguration(): boolean {
    return inClass("configuration", this.code) || this.code === "CONFIG";
  }
}

/**
 * S1000 always; P1003 only for direct debit (S1000 there is also "pending", never "charged").
 * A body without statusCode is not a success: every Applink response carries one.
 */
export function isSuccess(path: ApplinkPath, statusCode: string | undefined): boolean {
  if (statusCode === APPLINK.SUCCESS) return true;
  return path === "caas/direct/debit" && statusCode === APPLINK.DEBIT_PENDING;
}

/** HTTP status the API should answer with when an ApplinkError reaches a route. */
export function httpStatusFor(err: ApplinkError): number {
  if (isLowBalance(err.code)) return 402;
  if (err.code === APPLINK.WRONG_OTP) return 400;
  if (isOtpExpired(err.code)) return 410;
  if (err.code === APPLINK.TRX_EXISTS) return 409;
  if (err.code === "E1317" || err.code === "E1342" || err.code === "E1343") return 422;
  if (err.code === "TIMEOUT") return 504;
  return 502;
}
