"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { QrCode } from "@/components/QrCode";
import { RetryButton, useParamId } from "@/components/diagnosis/DiagnosisResult";
import { PageHeader } from "@/components/farmer/Shell";
import { PrescriptionView } from "@/components/payment/PrescriptionView";
import { Button } from "@/components/ui/Button";
import { EmptyState, Notice, Panel, Skeleton } from "@/components/ui/Display";
import { getPrescription, isApiError } from "@/lib/api";
import type { PrescriptionDetail } from "@/lib/api";
import { appUrl } from "@/lib/config";
import { useT } from "@/lib/i18n";

/** Show or print the prescription reference as a QR for the farmer (SRS DLR-6). */
export default function DealerSharePage() {
  const params = useParams<{ ref: string }>();
  const ref = useParamId(params?.ref);
  const { t } = useT();
  /** undefined = loading, null = not found */
  const [rx, setRx] = useState<PrescriptionDetail | null | undefined>(undefined);
  const [error, setError] = useState<"forbidden" | "failed" | null>(null);

  const load = useCallback(async () => {
    setRx(undefined);
    setError(null);
    try {
      setRx(await getPrescription(ref));
    } catch (e) {
      setError(isApiError(e) && (e.status === 403 || e.status === 401) ? "forbidden" : "failed");
    }
  }, [ref]);

  useEffect(() => {
    void load();
  }, [load]);

  if (error === "forbidden")
    return (
      <EmptyState
        icon="qr"
        title={t("এই প্রেসক্রিপশন আপনার দোকানের নয়", "This prescription wasn't sold by your shop")}
        body={t("শুধু আপনার দোকান থেকে বিক্রি হওয়া প্রেসক্রিপশন দেখা যায়।", "Only prescriptions sold from your shop can be shown.")}
      />
    );
  if (error === "failed")
    return (
      <div className="space-y-4 pt-8">
        <Notice tone="alarm">{t("প্রেসক্রিপশন আনা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Couldn't load the prescription. Check your internet and try again.")}</Notice>
        <RetryButton onClick={() => void load()} />
      </div>
    );
  if (rx === undefined)
    return (
      <div className="space-y-4 pt-8">
        <Skeleton className="mx-auto h-52 w-52" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  if (rx === null) return <EmptyState icon="qr" title={t("প্রেসক্রিপশন পাওয়া যায়নি", "Prescription not found")} />;

  const url = `${appUrl()}/prescriptions/${rx.ref}`;
  return (
    <div>
      <PageHeader back="/dealer/sales" />
      <div className="lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-10">
      <Panel className="lg:sticky lg:top-6 flex flex-col items-center px-4 py-6 text-center">
        <QrCode value={url} size={208} label={t(`প্রেসক্রিপশন ${rx.ref}-এর QR কোড`, `QR code for prescription ${rx.ref}`)} />
        <p className="mt-3 font-display text-3xl tracking-wide">{rx.ref}</p>
        <p className="mt-1 max-w-xs text-sm text-ink-2">
          {t("কৃষক ফোনের ক্যামেরায় স্ক্যান করলে প্রেসক্রিপশন খুলবে। এই কোড SMS করলেও আবার পাবেন।", "The farmer scans this with their phone camera to open the prescription, or SMS the code to get it again.")}
        </p>
        <Button variant="secondary" icon="printer" className="no-print mt-4" onClick={() => window.print()}>
          {t("প্রিন্ট করুন", "Print")}
        </Button>
      </Panel>
      <div className="mt-6 lg:mt-0">
        <PrescriptionView rx={rx} compact />
      </div>
      </div>
    </div>
  );
}
