import type { ReactNode } from "react";

/*
  Bilingual text for server components. Both languages go into the HTML; the CSS in
  globals.css (.l-bn / .l-en) shows the one that matches <html lang>, which LangProvider
  keeps in sync with the toggle. No JavaScript needed to read the page.
*/

export function Bi({ bn, en }: { bn: ReactNode; en: ReactNode }) {
  return (
    <>
      <span className="l-bn" lang="bn">
        {bn}
      </span>
      <span className="l-en" lang="en">
        {en}
      </span>
    </>
  );
}

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";

/** 16123 → ১৬১২৩ (server-side twin of toBnDigits, which lives in a client module). */
export function bnDigits(s: string | number): string {
  return String(s).replace(/[0-9]/g, (c) => BN_DIGITS[Number(c)]);
}

/** Taka amount in both scripts: { bn: "৳৫", en: "৳5" } */
export function taka(v: number): { bn: string; en: string } {
  const s = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(v);
  return { bn: `৳${bnDigits(s)}`, en: `৳${s}` };
}
