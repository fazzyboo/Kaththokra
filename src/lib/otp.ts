/**
 * Length of the codes Applink sends by SMS (subscriber OTP and CaaS debit OTP).
 * Seen live: 5 digits. Staff TOTP is separate and stays 6.
 * The API routes accept 4–8 digits, so only the UI depends on this value.
 */
export const APPLINK_OTP_LENGTH = 5;
