"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Display";
import { Checkbox, Field, OtpInput, PhoneInput, TextInput } from "@/components/ui/Form";
import { checkPinAccount, isApiError, pinSignIn, submitKyc } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { cleanNid, isNidFormat, isValidDob, NID_MIN_AGE, nidMatchesDob, yearsAgo } from "@/lib/nid";
import { isBanglalink, maskMsisdn, normalizeMsisdn } from "@/lib/phone";
import { cleanEmail, cleanName, EMAIL_MAX, isValidEmail, NAME_MAX, nameProblem } from "@/lib/profile";
import { useSession } from "@/lib/session";

/*
  Sign in and sign up in one flow (SRS ID-1): number → 4-digit PIN → for a new account,
  "About you" (name as on the NID, NID number, birth date, optional email).
  The NID is only format-checked and saved as PENDING: never tell the farmer it is verified.
  Interim: number + PIN instead of an SMS code, because Applink's otp/request subscribes the
  number and refuses it afterwards (E1351). The number is not proven by this flow.
  - /signin renders it full size; /prescriptions and /prescriptions/[ref] render it `compact`.
  - A farmer who is signed in but never saved a name always lands on the About-you step,
    so sign-up can't be left half done.
*/

const PIN_LENGTH = 4;

type Step = "number" | "pin" | "profile";
type Mode = "signin" | "signup";

type Props = {
  /** where to go when done (already checked with safeNext) */
  next: string;
  /** inline on another page: no page title */
  compact?: boolean;
  /** called instead of navigating to `next` when the flow finishes */
  onDone?: () => void;
};

type Tfn = ReturnType<typeof useT>["t"];
type Td = Pick<ReturnType<typeof useT>, "t" | "d">;

const invalidNumber = (t: Tfn) => t("০১৯ বা ০১৪ দিয়ে শুরু ১১ অঙ্কের নম্বর দিন", "Enter an 11-digit number starting 019 or 014");

function rateLimitText(e: unknown, { t, d }: Td): string | null {
  if (!isApiError(e) || e.code !== "RATE_LIMITED") return null;
  const secs = typeof e.data.retryAfter === "number" ? e.data.retryAfter : 0;
  const mins = Math.max(1, Math.ceil(secs / 60));
  return t(`অনেকবার চেষ্টা করা হয়েছে। ${d(String(mins))} মিনিট পরে আবার চেষ্টা করুন।`, `Too many tries. Try again in ${mins} min.`);
}

const networkText = (t: Tfn) => t("সংযোগ হয়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Couldn't connect. Check your internet and try again.");

export function AuthFlow({ next, compact, onDone }: Props) {
  const { t } = useT();
  const router = useRouter();
  const { ready, msisdnMasked, profileComplete } = useSession();
  const [step, setStep] = useState<Step>("number");
  const [phone, setPhone] = useState("");
  const [target, setTarget] = useState<{ msisdn: string; mode: Mode } | null>(null);
  /** from the sign-in response, in case the session reload after it failed */
  const [verifiedMasked, setVerifiedMasked] = useState<string | null>(null);

  // Signed in but the name was never saved: finish sign-up first.
  const shown: Step = ready && msisdnMasked && !profileComplete ? "profile" : step;

  const finish = () => {
    setStep("number");
    setTarget(null);
    if (onDone) onDone();
    else router.replace(next);
  };

  const heading =
    shown === "profile"
      ? { title: t("আপনার পরিচয়", "About you"), sub: t("শেষ ধাপ। জাতীয় পরিচয়পত্র (NID) দেখে লিখুন।", "Last step. Copy the details from your national ID (NID).") }
      : {
          title: t("সাইন ইন বা অ্যাকাউন্ট খুলুন", "Sign in or create an account"),
          sub: t("শুধু বাংলালিংক নম্বর। ৪ অঙ্কের পিন দিয়ে ঢুকুন।", "Banglalink numbers only. Sign in with a 4-digit PIN."),
        };

  return (
    <div>
      {compact ? (
        shown === "profile" ? <h2 className="mb-4 font-display text-[1.35rem] leading-tight text-ink">{heading.title}</h2> : null
      ) : (
        <div className="mb-6">
          <h1 className="font-display text-[1.75rem] leading-tight text-ink">{heading.title}</h1>
          <p className="mt-1.5 text-[0.98rem] leading-relaxed text-ink-2">{heading.sub}</p>
        </div>
      )}

      {shown === "number" ? (
        <NumberStep
          phone={phone}
          setPhone={setPhone}
          onNext={(msisdn, mode) => {
            setTarget({ msisdn, mode });
            setStep("pin");
          }}
        />
      ) : shown === "pin" && target ? (
        <PinStep
          msisdn={target.msisdn}
          mode={target.mode}
          onSwitchMode={(mode) => setTarget({ ...target, mode })}
          onChangeNumber={() => setStep("number")}
          onDone={(r) => {
            setVerifiedMasked(r.msisdnMasked);
            if (r.profileComplete) finish();
            else setStep("profile");
          }}
        />
      ) : (
        <ProfileStep
          masked={msisdnMasked ?? verifiedMasked}
          onSaved={finish}
          onSwitch={() => {
            setTarget(null);
            setStep("number");
          }}
        />
      )}

      <SmallPrint className={compact ? "mt-6" : "mt-8"} />
    </div>
  );
}

/* ---------------------------------------------------------------- step 1: number */

function NumberStep({
  phone,
  setPhone,
  onNext,
}: {
  phone: string;
  setPhone: (v: string) => void;
  onNext: (msisdn: string, mode: Mode) => void;
}) {
  const { t, d } = useT();
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = isBanglalink(phone);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    const msisdn = normalizeMsisdn(phone);
    if (!msisdn) return;
    setBusy(true);
    setError(null);
    try {
      const { exists } = await checkPinAccount(msisdn);
      onNext(msisdn, exists ? "signin" : "signup");
    } catch (err) {
      setError(rateLimitText(err, { t, d }) ?? (isApiError(err) && err.status === 400 ? invalidNumber(t) : networkText(t)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field
        htmlFor="auth-phone"
        label={t("বাংলালিংক নম্বর", "Banglalink number")}
        error={touched && !valid ? invalidNumber(t) : undefined}
        hint={t("এই ফোনে ৯০ দিন মনে থাকবে।", "This phone remembers you for 90 days.")}
      >
        <PhoneInput id="auth-phone" value={phone} onChange={setPhone} invalid={touched && !valid} autoFocus />
      </Field>
      {error ? <Notice tone="alarm">{error}</Notice> : null}
      <Button type="submit" size="lg" block loading={busy} iconRight="chevronRight">
        {t("এগিয়ে যান", "Continue")}
      </Button>
    </form>
  );
}

/* ---------------------------------------------------------------- step 2: PIN */

function PinStep({
  msisdn,
  mode,
  onSwitchMode,
  onChangeNumber,
  onDone,
}: {
  msisdn: string;
  mode: Mode;
  onSwitchMode: (mode: Mode) => void;
  onChangeNumber: () => void;
  onDone: (r: { msisdnMasked: string; profileComplete: boolean }) => void;
}) {
  const { t, d } = useT();
  const { refreshFarmer } = useSession();
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const masked = maskMsisdn(msisdn);
  const signup = mode === "signup";
  const mismatch = signup && confirmPin.length === PIN_LENGTH && confirmPin !== pin;
  const ready = pin.length === PIN_LENGTH && (!signup || (confirmPin.length === PIN_LENGTH && !mismatch));

  const reset = () => {
    setPin("");
    setConfirmPin("");
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await pinSignIn(msisdn, pin, mode);
      // The server set the 90-day cookie; load the session (name, subscription) from it.
      await refreshFarmer().catch(() => undefined);
      onDone(r);
    } catch (err) {
      reset();
      const code = isApiError(err) ? err.code : "";
      if (code === "ACCOUNT_EXISTS") {
        onSwitchMode("signin");
        setError(t("এই নম্বরে আগেই অ্যাকাউন্ট আছে। পিন দিয়ে সাইন ইন করুন।", "This number already has an account. Sign in with your PIN."));
      } else if (code === "NO_ACCOUNT") {
        onSwitchMode("signup");
        setError(t("এই নম্বরে অ্যাকাউন্ট নেই। নতুন পিন দিয়ে অ্যাকাউন্ট খুলুন।", "No account for this number. Choose a PIN to create one."));
      } else if (code === "WRONG_PIN") {
        const left = isApiError(err) && typeof err.data.attemptsLeft === "number" ? err.data.attemptsLeft : null;
        setError(
          left !== null && left > 0
            ? t(`পিন মেলেনি। আর ${d(String(left))} বার চেষ্টা করতে পারবেন।`, `Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left.`)
            : t("পিন মেলেনি। ১৫ মিনিট পরে আবার চেষ্টা করুন।", "Wrong PIN. Try again in 15 min."),
        );
      } else {
        setError(rateLimitText(err, { t, d }) ?? networkText(t));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="space-y-4" onSubmit={submit} noValidate>
      <p className="text-[1.02rem]">
        {signup
          ? t(`${d(masked)} নম্বরে নতুন অ্যাকাউন্ট। ৪ অঙ্কের একটি পিন বেছে নিন।`, `New account for ${masked}. Choose a 4-digit PIN.`)
          : t(`${d(masked)} নম্বরের পিন দিন।`, `Enter the PIN for ${masked}.`)}{" "}
        <button type="button" onClick={onChangeNumber} className="font-medium text-leaf-700 underline underline-offset-2">
          {t("বদলান", "Change")}
        </button>
      </p>
      <Field label={signup ? t("নতুন পিন", "New PIN") : t("পিন", "PIN")}>
        <OtpInput secret length={PIN_LENGTH} label={t("পিন", "PIN")} value={pin} onChange={setPin} invalid={!!error} autoFocus disabled={busy} />
      </Field>
      {signup ? (
        <Field
          label={t("পিন আবার দিন", "Enter the PIN again")}
          error={mismatch ? t("দুটি পিন মেলেনি", "The PINs don't match") : undefined}
        >
          <OtpInput secret length={PIN_LENGTH} label={t("পিন আবার", "PIN again")} value={confirmPin} onChange={setConfirmPin} invalid={mismatch} disabled={busy} />
        </Field>
      ) : null}
      {error ? <Notice tone="alarm">{error}</Notice> : null}
      <Button type="submit" size="lg" block disabled={!ready} loading={busy}>
        {signup ? t("অ্যাকাউন্ট খুলুন", "Create account") : t("সাইন ইন", "Sign in")}
      </Button>
      {signup ? (
        <p className="text-center text-xs text-ink-3">{t("পিনটি মনে রাখুন। কাউকে বলবেন না।", "Remember your PIN. Don't share it.")}</p>
      ) : null}
    </form>
  );
}

/* ---------------------------------------------------------------- step 3: about you */

function ProfileStep({ masked, onSaved, onSwitch }: { masked: string | null; onSaved: () => void; onSwitch: () => void }) {
  const { t, d } = useT();
  const { fullName, email: savedEmail, refreshFarmer, signOut } = useSession();
  const [name, setName] = useState(fullName ?? "");
  const [email, setEmail] = useState(savedEmail ?? "");
  const [nid, setNid] = useState("");
  const [dob, setDob] = useState("");
  const [consent, setConsent] = useState(false);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const problem = nameProblem(name);
  const emailOk = isValidEmail(email);
  const nameError = !touched || !problem ? undefined : problem === "length" ? nameLengthText(t) : nameCharsText(t);

  const nidOk = isNidFormat(nid);
  const dobOk = isValidDob(dob);
  const yearOk = !nidOk || !dobOk || nidMatchesDob(nid, dob);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (problem || !emailOk || !nidOk || !dobOk || !yearOk || !consent) return;
    setBusy(true);
    setError(null);
    try {
      await submitKyc({ fullName: cleanName(name), email: cleanEmail(email), nid: cleanNid(nid), dob, consent: true });
      await refreshFarmer().catch(() => undefined);
      onSaved();
    } catch (err) {
      if (isApiError(err) && err.status === 401) {
        // Session gone (expired or signed out elsewhere): start again from the number.
        await refreshFarmer().catch(() => undefined);
        onSwitch();
        return;
      }
      setError(kycError(err, { t, d }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      {masked ? (
        <p className="text-[0.95rem] text-ink-2">
          {t(`${d(masked)} নম্বরে সাইন ইন করেছেন।`, `Signed in as ${masked}.`)}{" "}
          <button
            type="button"
            onClick={() => void signOut("farmer").catch(() => undefined).finally(onSwitch)}
            className="text-ink-3 underline underline-offset-2"
          >
            {t("অন্য নম্বর", "Use another number")}
          </button>
        </p>
      ) : null}
      <Field htmlFor="auth-name" label={t("পুরো নাম", "Full name")} error={nameError} hint={t("NID-তে যেমন আছে", "As written on your NID")}>
        <TextInput
          id="auth-name"
          autoComplete="name"
          maxLength={NAME_MAX}
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={!!nameError || undefined}
          autoFocus
        />
      </Field>
      <Field
        htmlFor="auth-nid"
        label={t("NID নম্বর", "NID number")}
        error={touched && !nidOk ? t("NID নম্বর ১০, ১৩ বা ১৭ অঙ্কের হয়", "An NID number has 10, 13 or 17 digits") : undefined}
        hint={t("১০, ১৩ বা ১৭ অঙ্ক", "10, 13 or 17 digits")}
      >
        <TextInput
          id="auth-nid"
          inputMode="numeric"
          autoComplete="off"
          maxLength={25}
          value={nid}
          onChange={(e) => setNid(e.target.value.replace(/[^0-9০-৯\s-]/g, ""))}
          aria-invalid={(touched && !nidOk) || undefined}
        />
      </Field>
      <Field
        htmlFor="auth-dob"
        label={t("জন্ম তারিখ", "Date of birth")}
        error={
          touched && !dobOk
            ? t(`সঠিক জন্ম তারিখ দিন (বয়স অন্তত ${d(String(NID_MIN_AGE))} বছর)`, `Enter a valid birth date (age ${NID_MIN_AGE} or over)`)
            : touched && !yearOk
              ? t("জন্মসাল NID নম্বরের সাথে মেলেনি", "The birth year doesn't match the NID number")
              : undefined
        }
        hint={t("NID-তে যেমন আছে", "As written on your NID")}
      >
        <TextInput
          id="auth-dob"
          type="date"
          autoComplete="bday"
          max={yearsAgo(NID_MIN_AGE)}
          value={dob}
          onChange={(e) => setDob(e.target.value)}
          aria-invalid={(touched && (!dobOk || !yearOk)) || undefined}
        />
      </Field>
      <Field
        htmlFor="auth-email"
        label={
          <>
            {t("ইমেইল", "Email")} <span className="font-normal text-ink-3">({t("ঐচ্ছিক", "optional")})</span>
          </>
        }
        error={touched && !emailOk ? t("ইমেইল ঠিকানাটি ঠিক নেই", "That email address doesn't look right") : undefined}
        hint={t("শুধু রসিদ পাঠানোর জন্য", "For receipts only")}
      >
        <TextInput
          id="auth-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={EMAIL_MAX}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={(touched && !emailOk) || undefined}
        />
      </Field>
      <div className="space-y-1.5">
        <Checkbox id="auth-consent" checked={consent} onChange={setConsent}>
          {t(
            "পরিচয় যাচাইয়ের জন্য আমার NID নম্বর ও জন্ম তারিখ সংরক্ষণে আমি সম্মত।",
            "I agree to my NID number and birth date being stored to check my identity.",
          )}
        </Checkbox>
        {touched && !consent ? (
          <p className="text-sm text-alarm" role="alert">
            {t("এগিয়ে যেতে সম্মতি দিন", "Please agree to continue")}
          </p>
        ) : null}
      </div>
      {error ? <Notice tone="alarm">{error}</Notice> : null}
      <Button type="submit" size="lg" block loading={busy} iconRight="chevronRight">
        {t("শুরু করুন", "Get started")}
      </Button>
    </form>
  );
}


export const nameLengthText = (t: Tfn) => t("নাম ২ থেকে ৬০ অক্ষরের মধ্যে লিখুন", "Name must be 2 to 60 characters");
export const nameCharsText = (t: Tfn) =>
  t("নামে শুধু অক্ষর, স্পেস, ডট (.) আর হাইফেন (-) দিন", "Use only letters, spaces, dots (.) and hyphens (-)");

/** Error text for a failed POST /api/me/kyc (sign-up). */
function kycError(e: unknown, { t, d }: Td): string {
  if (isApiError(e) && e.code === "NID_TAKEN")
    return t("এই NID দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে। সাহায্যের জন্য ১৬১২৩-এ কল করুন।", "This NID is already used by another account. Call 16123 for help.");
  if (isApiError(e) && e.status === 409)
    return t("আপনার তথ্য আগেই জমা হয়েছে। পাতাটি আবার খুলুন।", "Your details were already submitted. Reload the page.");
  if (isApiError(e) && e.status === 400) return t("তথ্যগুলো আবার দেখুন।", "Check your details and try again.");
  return rateLimitText(e, { t, d }) ?? profileSaveError(e, { t, d });
}

/** Error text for a failed PATCH /api/me (Settings). */
export function profileSaveError(e: unknown, { t, d }: Pick<ReturnType<typeof useT>, "t" | "d">): string {
  if (isApiError(e) && e.code === "RATE_LIMITED") {
    const secs = typeof e.data.retryAfter === "number" ? e.data.retryAfter : 0;
    const mins = Math.max(1, Math.ceil(secs / 60));
    return t(`অনেকবার বদলানো হয়েছে। ${d(String(mins))} মিনিট পরে আবার চেষ্টা করুন।`, `Too many changes. Try again in ${mins} min.`);
  }
  if (isApiError(e) && e.code === "KYC_REQUIRED")
    return t("আগে সাইন ইন পাতা থেকে NID দিয়ে অ্যাকাউন্ট খোলা শেষ করুন।", "First finish creating your account with your NID, from the sign-in page.");
  if (isApiError(e) && e.status === 400) return t("নাম বা ইমেইল আবার দেখুন।", "Check your name and email.");
  return t("সংরক্ষণ করা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Couldn't save. Check your internet and try again.");
}

/* ---------------------------------------------------------------- small print */

function SmallPrint({ className }: { className?: string }) {
  const { t } = useT();
  return (
    <div className={cn("space-y-1.5 text-center text-xs leading-relaxed text-ink-3", className)}>
      <p>
        {t("চালিয়ে গেলে আপনি ", "By continuing you agree to the ")}
        <Link href="/terms" className="underline underline-offset-2">
          {t("ব্যবহারের শর্ত", "Terms of use")}
        </Link>
        {t(" ও ", " and ")}
        <Link href="/privacy" className="underline underline-offset-2">
          {t("গোপনীয়তা নীতি", "Privacy policy")}
        </Link>
        {t(" মেনে নিচ্ছেন।", ".")}
      </p>
      <p>
        {t(
          "আপনার নম্বরে শুধু কোড, প্রেসক্রিপশন আর সতর্কবার্তা SMS করা হয়।",
          "Your number is used only to send codes, prescriptions and alerts by SMS.",
        )}
      </p>
    </div>
  );
}
