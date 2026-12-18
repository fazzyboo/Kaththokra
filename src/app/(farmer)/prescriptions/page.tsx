"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CropGlyph } from "@/components/CropGlyph";
import { RetryButton } from "@/components/diagnosis/DiagnosisResult";
import { AuthFlow } from "@/components/auth/AuthFlow";
import { PageHeader } from "@/components/farmer/Shell";
import { LinkButton } from "@/components/ui/Button";
import { Badge, EmptyState, Notice, Panel, Skeleton } from "@/components/ui/Display";
import { Icon } from "@/components/ui/Icon";
import { getMyPrescriptions, isApiError } from "@/lib/api";
import { cropName, disease } from "@/lib/data";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import type { Prescription } from "@/lib/types";

export default function PrescriptionsPage() {
  const { t, d, date } = useT();
  const { ready, msisdnMasked, profileComplete, signOut, refreshFarmer } = useSession();
  /** undefined = loading, null = failed */
  const [list, setList] = useState<Prescription[] | null | undefined>(undefined);

  const load = useCallback(async () => {
    setList(undefined);
    try {
      setList(await getMyPrescriptions());
    } catch (e) {
      // Session expired on the server: reload it, which brings back the verify step.
      if (isApiError(e) && e.status === 401) await refreshFarmer().catch(() => undefined);
      setList(null);
    }
  }, [refreshFarmer]);

  useEffect(() => {
    if (msisdnMasked && profileComplete) void load();
  }, [msisdnMasked, profileComplete, load]);

  if (!ready) return null;

  // Signed out, or signed in but sign-up not finished (AuthFlow then shows "About you").
  if (!msisdnMasked || !profileComplete)
    return (
      <div>
        <PageHeader
          title={t("আমার প্রেসক্রিপশন", "My prescriptions")}
          subtitle={t("আগের প্রেসক্রিপশন দেখতে সাইন ইন করুন। শুধু বাংলালিংক নম্বর, SMS-এ কোড আসবে।", "Sign in to see past prescriptions. Banglalink numbers only; the code comes by SMS.")}
        />
        <div className="lg:max-w-lg">
          <AuthFlow next="/prescriptions" compact onDone={() => undefined} />
        </div>
      </div>
    );

  return (
    <div>
      <PageHeader
        title={t("আমার প্রেসক্রিপশন", "My prescriptions")}
        subtitle={
          <span className="flex items-center gap-2">
            {d(msisdnMasked)}
            <button onClick={() => void signOut("farmer").catch(() => undefined)} className="text-sm text-ink-3 underline underline-offset-2">
              {t("অন্য নম্বর", "Use another number")}
            </button>
          </span>
        }
      />
      {list === undefined ? (
        <div className="space-y-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : list === null ? (
        <div className="space-y-4">
          <Notice tone="alarm">{t("প্রেসক্রিপশন আনা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Couldn't load your prescriptions. Check your internet and try again.")}</Notice>
          <RetryButton onClick={() => void load()} />
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon="file"
          title={t("এখনো কোনো প্রেসক্রিপশন নেই", "No prescriptions yet")}
          body={t("পাতার ছবি দিয়ে রোগ নির্ণয় করুন।", "Diagnose a leaf to get started.")}
          action={<LinkButton href="/diagnose" icon="camera">{t("রোগ নির্ণয়", "Diagnose")}</LinkButton>}
        />
      ) : (
        <Panel className="divide-y divide-line overflow-hidden lg:grid lg:grid-cols-2 lg:gap-4 lg:divide-y-0 lg:rounded-none lg:border-0">
          {list.map((rx) => {
            const dis = disease(rx.diseaseCode);
            return (
              <Link key={rx.ref} href={`/prescriptions/${rx.ref}`} className="flex items-center gap-3.5 px-4 py-4 hover:bg-mist/70 lg:rounded-sheet lg:border lg:border-line">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-mist">
                  <CropGlyph crop={rx.crop} size={32} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[1.02rem] font-medium">{dis ? t(dis.name) : rx.diseaseCode}</span>
                  <span className="block text-sm text-ink-3">
                    {t(cropName(rx.crop))}, {date(rx.paidAt)}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className="text-xs text-ink-3">{rx.ref}</span>
                  {rx.channel === "dealer" ? <Badge>{t("ডিলার", "Dealer")}</Badge> : rx.channel === "ussd" ? <Badge>USSD</Badge> : null}
                </span>
                <Icon name="chevronRight" size={18} className="text-ink-3" />
              </Link>
            );
          })}
        </Panel>
      )}
      <p className="mt-5 text-sm text-ink-3">
        {t("রেফারেন্স কোড SMS করলে যেকোনো প্রেসক্রিপশন বিনামূল্যে আবার পাবেন।", "SMS any reference code to get that prescription again, free.")}
      </p>
    </div>
  );
}
