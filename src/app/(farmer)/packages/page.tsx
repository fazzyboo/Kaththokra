"use client";

import { useCallback, useEffect, useState } from "react";
import { PackageCard } from "@/components/PackageCard";
import { RetryButton } from "@/components/diagnosis/DiagnosisResult";
import { PageHeader } from "@/components/farmer/Shell";
import { EmptyState, Notice, Skeleton } from "@/components/ui/Display";
import { getPackages } from "@/lib/api";
import { useT } from "@/lib/i18n";
import type { PackageRow } from "@/lib/package-types";

export default function PackagesPage() {
  const { t } = useT();
  /** undefined = loading, null = failed */
  const [list, setList] = useState<PackageRow[] | null | undefined>(undefined);

  const load = useCallback(async () => {
    setList(undefined);
    setList(await getPackages().catch(() => null));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <PageHeader
        title={t("প্যাকেজ", "Packages")}
        subtitle={t("টাকা কাটে বাংলালিংক ব্যালেন্স থেকে, শুধু আপনি কোড দিয়ে সম্মতি দিলে।", "Paid from your Banglalink balance, only after you confirm with a code.")}
      />
      {list === undefined ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : list === null ? (
        <div className="space-y-4">
          <Notice tone="alarm">{t("প্যাকেজ আনা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Couldn't load the packages. Check your internet and try again.")}</Notice>
          <RetryButton onClick={() => void load()} />
        </div>
      ) : list.length === 0 ? (
        <EmptyState icon="wallet" title={t("এখনো কোনো প্যাকেজ নেই", "No packages yet")} body={t("রোগের নাম জানা সবসময় বিনামূল্যে।", "Knowing the disease name is always free.")} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => (
            <PackageCard key={p.id} pack={p} />
          ))}
        </div>
      )}
    </div>
  );
}
