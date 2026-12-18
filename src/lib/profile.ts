/*
  Farmer profile rules, shared by the sign-up form and PATCH /api/me (no "use client":
  the server imports this too).
*/

export const NAME_MIN = 2;
export const NAME_MAX = 60;
export const EMAIL_MAX = 120;

/**
 * Letters only (Bangla or English), plus spaces, dots and hyphens. Bangla needs its vowel
 * signs and the joiners (ZWJ / ZWNJ) that keyboards insert; Bangla digits are not letters.
 */
const NAME_RE = /^(?:[A-Za-z .\-‌‍]|(?![০-৯])\p{Script=Bengali})+$/u;

/** Plain address check (one @, a dot in the domain, no spaces). The SMS is the real channel. */
const EMAIL_RE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

/** Trim and collapse runs of whitespace to one space. */
export function cleanName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export type NameProblem = "length" | "chars";

export function nameProblem(raw: string): NameProblem | null {
  const name = cleanName(raw);
  if (name.length < NAME_MIN || name.length > NAME_MAX) return "length";
  if (!NAME_RE.test(name)) return "chars";
  return null;
}

export function cleanEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Empty is valid (it clears the email). */
export function isValidEmail(raw: string): boolean {
  const email = cleanEmail(raw);
  return email === "" || (email.length <= EMAIL_MAX && EMAIL_RE.test(email));
}

/** First word of the name, for the top bar. */
export function firstName(fullName: string | null | undefined): string | null {
  const first = fullName?.trim().split(/\s+/)[0];
  return first || null;
}
