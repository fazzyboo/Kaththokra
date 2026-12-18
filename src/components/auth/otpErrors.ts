import { isApiError } from "@/lib/api";
import type { useT } from "@/lib/i18n";

/* OTP error messages shared by sign-in (AuthFlow), alerts opt-in and dealer onboarding. */

type T = ReturnType<typeof useT>;

/** Error text for a failed OTP request (number verification, alerts). */
export function otpRequestError(e: unknown, { t, d }: Pick<T, "t" | "d">): string {
  if (isApiError(e) && e.code === "RATE_LIMITED") {
    const secs = typeof e.data.retryAfter === "number" ? e.data.retryAfter : 0;
    const mins = Math.max(1, Math.ceil(secs / 60));
    return t(`অনেকবার কোড চাওয়া হয়েছে। ${d(String(mins))} মিনিট পরে আবার চেষ্টা করুন।`, `Too many codes asked for. Try again in ${mins} min.`);
  }
  if (isApiError(e) && e.status === 400) return t("০১৯ বা ০১৪ দিয়ে শুরু ১১ অঙ্কের নম্বর দিন", "Enter an 11-digit number starting 019 or 014");
  return t("কোড পাঠানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Couldn't send the code. Check your internet and try again.");
}

/**
 * Error text for a rejected OTP code (number verification, alerts).
 * `dead` = this code can't be used any more (expired / too many tries): only a new code helps.
 */
export function otpCodeError(e: unknown, { t, d }: Pick<T, "t" | "d">): { text: string; dead: boolean } {
  const code = isApiError(e) ? e.code : "";
  const left = isApiError(e) && typeof e.data.attemptsLeft === "number" ? e.data.attemptsLeft : null;
  if (code === "WRONG_CODE" && left !== null && left > 0)
    return { text: t(`কোড মেলেনি। আর ${d(String(left))} বার চেষ্টা করতে পারবেন।`, `That code didn't match. ${left} ${left === 1 ? "try" : "tries"} left.`), dead: false };
  if (code === "WRONG_CODE") return { text: t("কোড মেলেনি। SMS-এর কোডটি আবার দেখুন।", "That code didn't match. Check the SMS again."), dead: left === 0 };
  if (code === "LOCKED") return { text: t("অনেকবার ভুল কোড দেওয়া হয়েছে। নতুন কোড নিন।", "Too many wrong codes. Ask for a new code."), dead: true };
  if (code === "EXPIRED") return { text: t("কোডের মেয়াদ শেষ। নতুন কোড নিন।", "The code has expired. Ask for a new one."), dead: true };
  if (code === "NOT_REGISTERED")
    return { text: t("এই নম্বর এখন যাচাই করা যাচ্ছে না। পরে আবার চেষ্টা করুন।", "This number can't be verified right now. Try again later."), dead: false };
  return { text: t("যাচাই করা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Couldn't verify. Check your internet and try again."), dead: false };
}
