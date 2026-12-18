"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { Mark } from "@/components/Brand";
import { LangToggle } from "@/components/farmer/Shell";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Display";
import { Field, OtpInput, TextInput } from "@/components/ui/Form";
import { adminLogin, adminLoginTotp, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/session";

/** Staff sign-in: email + password + TOTP from an authenticator app (SRS ID-6). Not Applink OTP. */
export default function AdminLoginPage() {
  const { t } = useT();
  const router = useRouter();
  const { refreshAdmin } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [step, setStep] = useState<"password" | "totp">("password");
  const [totp, setTotp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);

  const waitText = (e: unknown) => {
    const secs = isApiError(e) && typeof e.data.retryAfter === "number" ? e.data.retryAfter : 0;
    const mins = Math.max(1, Math.ceil(secs / 60));
    return t(`অনেকবার ভুল হয়েছে। ${mins} মিনিট পরে আবার চেষ্টা করুন।`, `Too many tries. Try again in ${mins} min.`);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (step === "password") {
      if (!email.includes("@") || !password) return setError(t("ইমেইল ও পাসওয়ার্ড দিন।", "Enter your email and password."));
      setBusy(true);
      try {
        const r = await adminLogin(email.trim(), password);
        setChallengeId(r.challengeId);
        setTotp("");
        setStep("totp");
      } catch (err) {
        if (isApiError(err) && err.status === 401) setError(t("ইমেইল বা পাসওয়ার্ড ভুল।", "Wrong email or password."));
        else if (isApiError(err) && err.code === "RATE_LIMITED") setError(waitText(err));
        else setError(t("সাইন ইন করা যায়নি। আবার চেষ্টা করুন।", "Couldn't sign in. Please try again."));
      } finally {
        setBusy(false);
      }
      return;
    }
    if (totp.length !== 6 || !challengeId) return;
    setBusy(true);
    try {
      await adminLoginTotp(challengeId, totp);
    } catch (err) {
      setBusy(false);
      setTotp("");
      const c = isApiError(err) ? err.code : "";
      const left = isApiError(err) && typeof err.data.attemptsLeft === "number" ? err.data.attemptsLeft : null;
      if (c === "WRONG_CODE" && left !== null && left > 0) {
        setError(t(`কোড মেলেনি। আর ${left} বার চেষ্টা করতে পারবেন।`, `Wrong code. ${left} ${left === 1 ? "try" : "tries"} left.`));
      } else if (c === "WRONG_CODE" || c === "LOCKED" || c === "EXPIRED" || (isApiError(err) && err.status === 401)) {
        // The sign-in challenge is used up: start again from the password.
        setStep("password");
        setChallengeId(null);
        setPassword("");
        setError(
          c === "EXPIRED"
            ? t("সময় শেষ। আবার পাসওয়ার্ড দিন।", "Sign-in expired. Enter your password again.")
            : t("অনেকবার ভুল কোড। আবার পাসওয়ার্ড দিন।", "Too many wrong codes. Enter your password again."),
        );
      } else if (c === "RATE_LIMITED") setError(waitText(err));
      else setError(t("সাইন ইন করা যায়নি। আবার চেষ্টা করুন।", "Couldn't sign in. Please try again."));
      return;
    }
    // The server set the 12-hour admin cookie: load the admin session from it.
    await refreshAdmin().catch(() => undefined);
    setBusy(false);
    router.replace("/admin");
  };

  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-ink lg:block">
        <svg viewBox="0 0 600 600" className="absolute -bottom-40 -right-40 h-[44rem] w-[44rem] opacity-40" aria-hidden="true">
          {[280, 240, 205, 172, 140, 110, 82, 56].map((r, i) => (
            <ellipse key={r} cx={300 + (i % 2 ? 3 : -2)} cy={300 + (i % 3 ? -2 : 2)} rx={r} ry={r - 4} fill="none" stroke="#4aa271" strokeWidth={1.4} />
          ))}
        </svg>
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white">
              <Mark size={36} />
            </span>
            <span className="font-display text-2xl">কাঠঠোকরা</span>
          </div>
          <p className="max-w-sm font-display text-[2.2rem] leading-tight">
            {t("রোগ, পেমেন্ট আর জ্ঞানভান্ডার এক জায়গায়।", "Diagnoses, payments and the knowledge base in one place.")}
          </p>
        </div>
      </div>
      <div className="flex flex-col px-6 py-6">
        <div className="flex justify-end">
          <LangToggle />
        </div>
        <form onSubmit={submit} className="m-auto w-full max-w-sm space-y-5 py-10">
          <div>
            <Mark size={40} className="lg:hidden" />
            <h1 className="mt-3 font-display text-[1.9rem]">{t("টিম সাইন-ইন", "Team sign-in")}</h1>
            <p className="mt-1 text-ink-2">{t("অ্যাডমিন, কৃষিবিদ ও বিশ্লেষকদের জন্য।", "For admins, agronomists and analysts.")}</p>
          </div>
          {step === "password" ? (
            <>
              <Field label={t("ইমেইল", "Email")} htmlFor="email">
                <TextInput id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
              <Field label={t("পাসওয়ার্ড", "Password")} htmlFor="pw">
                <TextInput id="pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
            </>
          ) : (
            <Field label={t("অথেনটিকেটর অ্যাপের ৬ অঙ্কের কোড", "6-digit code from your authenticator app")}>
              <OtpInput label={t("TOTP কোড", "TOTP code")} value={totp} onChange={setTotp} autoFocus />
            </Field>
          )}
          {error ? <Notice tone="alarm">{error}</Notice> : null}
          <Button type="submit" size="lg" block loading={busy} disabled={step === "totp" && totp.length !== 6}>
            {step === "password" ? t("পরের ধাপ", "Continue") : t("সাইন ইন", "Sign in")}
          </Button>
          <p className="text-center text-xs text-ink-3">{t("প্রতিটি সাইন-ইন অডিট লগে রেকর্ড হয়।", "Every sign-in is recorded in the audit log.")}</p>
        </form>
      </div>
    </main>
  );
}
