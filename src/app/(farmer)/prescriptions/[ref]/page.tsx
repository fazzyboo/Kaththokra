"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { RetryButton, useParamId } from "@/components/diagnosis/DiagnosisResult";
import { AuthFlow } from "@/components/auth/AuthFlow";
import { PageHeader } from "@/components/farmer/Shell";
import { PrescriptionView } from "@/components/payment/PrescriptionView";
import { LinkButton } from "@/components/ui/Button";
import { EmptyState, Notice, Skeleton } from "@/components/ui/Display";
import { getPrescription, isApiError } from "@/lib/api";
import type { PrescriptionDetail } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/session";

type Load =
  | { s: "loading" }
  | { s: "ok"; rx: PrescriptionDetail }
  | { s: "missing" }
  | { s: "forbidden" }
  | { s: "error" };

export default function PrescriptionPage() {
  const params = useParams<{ ref: string }>();
  const ref = useParamId(params?.ref);
  const { t } = useT();
  const { ready, msisdnMasked, profileComplete } = useSession();
  /** signed in, but sign-up stopped before the name: finish it before anything else */
  const halfSignedUp = ready && !!msisdnMasked && !profileComplete;
  const [state, setState] = useState<Load>({ s: "loading" });
  /** set after a verification that still didn't match this prescription's number */
  const [mismatch, setMismatch] = useState(false);

  const load = useCallback(
    async (afterVerify = false) => {
      setState({ s: "loading" });
      try {
        const rx = await getPrescription(ref);
        setState(rx ? { s: "ok", rx } : { s: "missing" });
        setMismatch(false);
      } catch (e) {
        if (isApiError(e) && (e.status === 403 || e.status === 401)) {
          setState({ s: "forbidden" });
          setMismatch(afterVerify);
        } else setState({ s: "error" });
      }
    },
    [ref],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <PageHeader
        back="/prescriptions"
        {...(state.s === "forbidden" && !halfSignedUp
          ? {
              title: t("সাইন ইন করুন", "Sign in"),
              subtitle: t("যে নম্বরে এই প্রেসক্রিপশন পাঠানো হয়েছিল, সেটি দিয়ে সাইন ইন করুন।", "Sign in with the number this prescription was sent to."),
            }
          : {})}
      />
      {halfSignedUp ? (
        <div className="lg:max-w-lg">
          <AuthFlow next={`/prescriptions/${ref}`} compact onDone={() => void load(true)} />
        </div>
      ) : state.s === "loading" ? (
        <div className="space-y-4 pt-2">
          <Skeleton className="h-8 w-2/3" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : state.s === "ok" ? (
        <PrescriptionView rx={state.rx} />
      ) : state.s === "forbidden" ? (
        <div className="space-y-4 lg:max-w-lg">
          {mismatch ? (
            <Notice tone="sun">
              {t("এই নম্বরে প্রেসক্রিপশনটি পাঠানো হয়নি। যে নম্বর থেকে টাকা দিয়েছিলেন সেটি দিন।", "This prescription wasn't sent to that number. Use the number you paid from.")}
            </Notice>
          ) : null}
          <AuthFlow next={`/prescriptions/${ref}`} compact onDone={() => void load(true)} />
        </div>
      ) : state.s === "error" ? (
        <div className="space-y-4">
          <Notice tone="alarm">{t("প্রেসক্রিপশন আনা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Couldn't load the prescription. Check your internet and try again.")}</Notice>
          <RetryButton onClick={() => void load()} />
        </div>
      ) : (
        <EmptyState
          icon="file"
          title={t("প্রেসক্রিপশন পাওয়া যায়নি", "Prescription not found")}
          body={t("রেফারেন্স কোডটি আবার দেখুন।", "Check the reference code.")}
          action={<LinkButton href="/prescriptions">{t("সব প্রেসক্রিপশন", "All prescriptions")}</LinkButton>}
        />
      )}
    </div>
  );
}
