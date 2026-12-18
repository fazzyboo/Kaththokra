/*
  Bangladesh NID rules, shared by the sign-up form and POST /api/me/kyc.
  Format checks only: they catch typing mistakes, they do not prove the NID is real or
  belongs to this person. That needs a lookup against the Election Commission's data.
*/

/** Citizens can register for an NID from 16. */
export const NID_MIN_AGE = 16;
const MAX_AGE = 120;

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/** Bangla digits → ASCII; spaces and hyphens dropped. */
export function cleanNid(raw: string): string {
  return raw.replace(/[০-৯]/g, (c) => String(BN_DIGITS.indexOf(c))).replace(/[\s-]/g, "");
}

/** Smart card: 10 digits. Old card: 13, or 17 = birth year + the same 13. */
export function isNidFormat(raw: string): boolean {
  const nid = cleanNid(raw);
  return /^(?:\d{10}|\d{13}|\d{17})$/.test(nid) && !/^(\d)\1+$/.test(nid);
}

/** A 17-digit NID starts with the holder's birth year. */
export function nidMatchesDob(raw: string, dob: string): boolean {
  const nid = cleanNid(raw);
  return nid.length !== 17 || nid.slice(0, 4) === dob.slice(0, 4);
}

/** One form per card: 13-digit numbers get their birth year, so 13 and 17 compare equal. */
export function canonicalNid(raw: string, dob: string): string {
  const nid = cleanNid(raw);
  return nid.length === 13 ? `${dob.slice(0, 4)}${nid}` : nid;
}

/** "YYYY-MM-DD", a real date, age 16 to 120. */
export function isValidDob(dob: string, now = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return false;
  const date = new Date(`${dob}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dob) return false;
  return dob <= yearsAgo(NID_MIN_AGE, now) && dob >= yearsAgo(MAX_AGE, now);
}

/** Today's date `years` ago, as "YYYY-MM-DD". */
export function yearsAgo(years: number, now = new Date()): string {
  return `${now.getUTCFullYear() - years}${now.toISOString().slice(4, 10)}`;
}
