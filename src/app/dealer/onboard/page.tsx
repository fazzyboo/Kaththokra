"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { PageHeader } from "@/components/farmer/Shell";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Display";
import { Field, OtpInput, PhoneInput, Select, TextInput } from "@/components/ui/Form";
import { dealerResetPin, dealerSignIn, dealerSignUp, isApiError } from "@/lib/api";
import { UPAZILAS } from "@/lib/data";
import { useT } from "@/lib/i18n";
import { normalizeMsisdn } from "@/lib/phone";
import { useSession } from "@/lib/session";

const PIN_LENGTH = 4;
/** PIN reset code from an admin. */
const CODE_LENGTH = 6;

/** Dealer sign-up (shop, number, PIN; then an admin approves it) sign-in, and a new PIN with a code from an admin. */
export default function DealerOnboardPage() {
  const { t, d } = useT();
  const router = useRouter();
  const { refreshDealer } = useSession();
  const [mode, setMode] = useState<"signup" | "signin" | "reset">("signup");
  const [shop, setShop] = useState("");
  const [upz, setUpz] = useState("SRJ-ULL");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [code, setCode] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signup = mode === "signup";
  const reset = mode === "reset";
  /** Choosing a PIN, so it is asked twice. */
  const newPin = signup || reset;
  const msisdn = normalizeMsisdn(phone);
  const shopOk = shop.trim().length >= 2;
  const mismatch = newPin && pin2.length === PIN_LENGTH && pin2 !== pin;
  const pinOk = pin.length === PIN_LENGTH && (!newPin || pin2 === pin);
  const codeOk = !reset || code.length === CODE_LENGTH;

  const switchTo = (m: typeof mode) => {
    setMode(m);
    setPin("");
    setPin2("");
    setCode("");
    setTouched(false);
  };

  const errorText = (e: unknown): string => {
    const code = isApiError(e) ? e.code : "";
    if (reset && code === "NO_ACCOUNT") return t("এই নম্বরে চালু কোনো কোড নেই। কাঠঠোকরা টিমের কাছে নতুন কোড চান।", "There is no valid code for this number. Ask the Kaththokra team for a new one.");
    if (reset && code === "WRONG_PIN") return t("কোড মেলেনি। আবার দেখে লিখুন।", "Wrong code. Check it and try again.");
    if (code === "ACCOUNT_EXISTS") return t("এই নম্বরে আগেই ডিলার অ্যাকাউন্ট আছে। পিন দিয়ে সাইন ইন করুন।", "This number already has a dealer account. Sign in with your PIN.");
    if (code === "NO_ACCOUNT") return t("এই নম্বরে ডিলার অ্যাকাউন্ট নেই। আগে নিবন্ধন করুন।", "No dealer account for this number. Sign up first.");
    if (code === "WRONG_PIN") {
      const left = isApiError(e) && typeof e.data.attemptsLeft === "number" ? e.data.attemptsLeft : 0;
      return left > 0
        ? t(`পিন মেলেনি। আর ${d(String(left))} বার চেষ্টা করতে পারবেন।`, `Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left.`)
        : t("পিন মেলেনি। ১৫ মিনিট পরে আবার চেষ্টা করুন।", "Wrong PIN. Try again in 15 min.");
    }
    if (code === "RATE_LIMITED") return t("অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।", "Too many tries. Please try again later.");
    if (isApiError(e) && e.status === 403) return t("এই ডিলার অ্যাকাউন্ট বন্ধ আছে। হেল্পলাইনে কল করুন।", "This dealer account is not active. Call the helpline.");
    if (isApiError(e) && e.status === 400) return t("তথ্যগুলো আবার দেখুন।", "Check your details and try again.");
    return t("সংযোগ হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Couldn't connect. Check your internet and try again.");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!msisdn || !pinOk || !codeOk || (signup && !shopOk)) return;
    setBusy(true);
    setError(null);
    try {
      if (signup) await dealerSignUp({ shopName: shop.trim(), upazila: upz, msisdn, pin });
      else if (reset) await dealerResetPin(msisdn, code, pin);
      else await dealerSignIn(msisdn, pin);
    } catch (err) {
      setBusy(false);
      const errCode = isApiError(err) ? err.code : "";
      if (errCode === "ACCOUNT_EXISTS") switchTo("signin");
      else if (errCode === "NO_ACCOUNT" && !reset) switchTo("signup");
      else if (reset) setCode("");
      else setPin("");
      if (!reset) setPin2("");
      setError(errorText(err));
      return;
    }
    // The server set the 30-day dealer cookie: load the dealer session from it.
    await refreshDealer().catch(() => undefined);
    setBusy(false);
    router.replace("/dealer");
  };

  return (
    <div>
      <PageHeader
        title={signup ? t("ডিলার হিসেবে যোগ দিন", "Join as a dealer") : reset ? t("নতুন পিন দিন", "Set a new PIN") : t("ডিলার সাইন ইন", "Dealer sign-in")}
        subtitle={
          signup
            ? t(
                "কৃষকের পাতার ছবি তুলে রোগ নির্ণয় করুন। প্রতিটি বিক্রিত প্রেসক্রিপশনে কমিশন পাবেন।",
                "Diagnose leaves for farmers at your shop. Earn commission on every prescription sold.",
              )
            : reset
              ? t("কাঠঠোকরা টিমকে পিন রিসেট করতে বলুন। নিবন্ধিত নম্বরে ৬ অঙ্কের কোড পাবেন।", "Ask the Kaththokra team for a PIN reset. You get a 6-digit code on your registered number.")
              : t("আপনার নম্বর ও ৪ অঙ্কের পিন দিন।", "Enter your number and 4-digit PIN.")
        }
      />
      <form onSubmit={submit} className="space-y-5" noValidate>
        {signup ? (
          <>
            <Field label={t("দোকানের নাম", "Shop name")} htmlFor="shop" error={touched && !shopOk ? t("দোকানের নাম দিন", "Enter your shop name") : undefined}>
              <TextInput id="shop" maxLength={60} value={shop} onChange={(e) => setShop(e.target.value)} placeholder={t("যেমন: মা কৃষি বিতান", "e.g. Ma Krishi Bitan")} />
            </Field>
            <Field label={t("উপজেলা", "Upazila")} htmlFor="d-upz">
              <Select id="d-upz" value={upz} onChange={(e) => setUpz(e.target.value)}>
                {UPAZILAS.map((u) => (
                  <option key={u.code} value={u.code}>
                    {t(u.name)}, {t(u.district)}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        ) : null}
        <Field
          label={t("আপনার বাংলালিংক নম্বর", "Your Banglalink number")}
          htmlFor="d-phone"
          error={touched && !msisdn ? t("০১৯ বা ০১৪ দিয়ে শুরু ১১ অঙ্কের নম্বর দিন", "Enter an 11-digit number starting 019 or 014") : undefined}
          hint={signup ? t("অনুমোদনের আগে এই নম্বরে কল করা হবে", "We call this number before approval") : undefined}
        >
          <PhoneInput id="d-phone" value={phone} onChange={setPhone} invalid={touched && !msisdn} />
        </Field>
        {reset ? (
          <Field label={t("৬ অঙ্কের কোড", "6-digit code")} error={touched && !codeOk ? t("৬ অঙ্কের কোড দিন", "Enter the 6-digit code") : undefined}>
            <OtpInput length={CODE_LENGTH} label={t("কোড", "Code")} value={code} onChange={setCode} disabled={busy} />
          </Field>
        ) : null}
        <Field label={newPin ? t("৪ অঙ্কের একটি পিন বেছে নিন", "Choose a 4-digit PIN") : t("পিন", "PIN")} error={touched && pin.length !== PIN_LENGTH ? t("৪ অঙ্কের পিন দিন", "Enter a 4-digit PIN") : undefined}>
          <OtpInput secret length={PIN_LENGTH} label={t("পিন", "PIN")} value={pin} onChange={setPin} disabled={busy} />
        </Field>
        {newPin ? (
          <Field
            label={t("পিন আবার দিন", "Enter the PIN again")}
            error={mismatch || (touched && pin.length === PIN_LENGTH && pin2 !== pin) ? t("দুটি পিন মেলেনি", "The PINs don't match") : undefined}
          >
            <OtpInput secret length={PIN_LENGTH} label={t("পিন আবার", "PIN again")} value={pin2} onChange={setPin2} invalid={mismatch} disabled={busy} />
          </Field>
        ) : null}
        {signup ? (
          <>
            <Notice icon="clock">
              {t("নিবন্ধনের পরে আমরা দোকান যাচাই করব। অনুমোদনের আগে কোনো সেবা চালু হবে না।", "After you sign up we check the shop. Nothing can be used until it is approved.")}
            </Notice>
            <Notice icon="wallet">{t("কমিশন: কাঠঠোকরার আয়ের ৩০%, প্রতি মাসে পরিশোধ।", "Commission: 30% of Kaththokra's share, paid monthly.")}</Notice>
          </>
        ) : null}
        {error ? <Notice tone="alarm">{error}</Notice> : null}
        <Button type="submit" size="lg" block loading={busy}>
          {signup ? t("নিবন্ধন করুন", "Sign up") : reset ? t("পিন সেট করুন", "Set PIN") : t("সাইন ইন", "Sign in")}
        </Button>
        {mode === "signin" ? (
          <button
            type="button"
            className="mx-auto block text-[0.95rem] font-medium text-leaf-700 underline underline-offset-2"
            onClick={() => {
              switchTo("reset");
              setError(null);
            }}
          >
            {t("পিন ভুলে গেছেন?", "Forgot your PIN?")}
          </button>
        ) : null}
        <p className="text-center text-[0.95rem] text-ink-2">
          {signup ? t("আগেই নিবন্ধন করেছেন?", "Already signed up?") : reset ? t("পিন মনে আছে?", "Remember your PIN?") : t("নতুন ডিলার?", "New dealer?")}{" "}
          <button
            type="button"
            className="font-medium text-leaf-700 underline underline-offset-2"
            onClick={() => {
              switchTo(mode === "signin" ? "signup" : "signin");
              setError(null);
            }}
          >
            {newPin ? t("সাইন ইন করুন", "Sign in") : t("নিবন্ধন করুন", "Sign up")}
          </button>
        </p>
      </form>
    </div>
  );
}
