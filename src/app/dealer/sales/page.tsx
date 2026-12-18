"use client";

import { useCallback, useEffect, useState } from "react";
import { SaleRow } from "@/components/dealer/SaleRow";
import { RetryButton } from "@/components/diagnosis/DiagnosisResult";
import { PageHeader } from "@/components/farmer/Shell";
import { EmptyState, KeyValue, Notice, Panel, Skeleton } from "@/components/ui/Display";
import { Segmented } from "@/components/ui/Form";
import { getDealerSales, getDealerStats } from "@/lib/api";
import type { DealerSalesFilter, DealerStats } from "@/lib/api";
import { DEV_SHARE_PER_RX, DEALER_COMMISSION_RATE } from "@/lib/dealer-data";
import type { DealerSale } from "@/lib/dealer-data";
import { useT } from "@/lib/i18n";

type Filter = DealerSalesFilter;

export default function DealerSalesPage() {
  const { t, tk, n, pct, date } = useT();
  const [filter, setFilter] = useState<Filter>("all");
  const [stats, setStats] = useState<DealerStats | null>(null);
  const [statsFailed, setStatsFailed] = useState(false);
  /** undefined = loading, null = failed */
  const [list, setList] = useState<DealerSale[] | null | undefined>(undefined);

  const loadStats = useCallback(async () => {
    setStatsFailed(false);
    setStats(null);
    try {
      setStats(await getDealerStats());
    } catch {
      setStatsFailed(true);
    }
  }, []);

  // The filter runs on the server (?filter=all|paid|issues).
  const loadSales = useCallback(async (f: Filter) => {
    setList(undefined);
    try {
      setList(await getDealerSales(f));
    } catch {
      setList(null);
    }
  }, []);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  useEffect(() => {
    void loadSales(filter);
  }, [filter, loadSales]);

  return (
    <div>
      <PageHeader title={t("বিক্রি ও কমিশন", "Sales and commission")} />
      <div className="lg:grid lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start lg:gap-10">
      <div className="lg:sticky lg:top-6">

      {statsFailed ? (
        <div className="space-y-3">
          <Notice tone="alarm">{t("হিসাব আনা যায়নি। আবার চেষ্টা করুন।", "Couldn't load the totals. Please try again.")}</Notice>
          <RetryButton onClick={() => void loadStats()} />
        </div>
      ) : !stats ? (
        <Skeleton className="h-44 w-full" />
      ) : (
      <Panel className="px-4">
        <KeyValue
          rows={[
            { k: t("এই মাসে বিক্রি", "Sold this month"), v: n(stats.monthSales) },
            { k: t("এই মাসে নির্ণয়", "Diagnoses this month"), v: n(stats.monthDiagnoses) },
            { k: t("জমা কমিশন", "Commission so far"), v: <span className="text-lg">{tk(stats.monthCommission, 2)}</span> },
            {
              k: t("শেষ পরিশোধ", "Last payout"),
              v: stats.lastPayout
                ? t(`${tk(stats.lastPayout.amount, 2)}, ${date(stats.lastPayout.paidOn)}`, `${tk(stats.lastPayout.amount, 2)} on ${date(stats.lastPayout.paidOn)}`)
                : t("এখনো হয়নি", "None yet"),
            },
          ]}
        />
      </Panel>
      )}
      <p className="mt-2 text-sm text-ink-3">
        {t(
          `প্রতি প্রেসক্রিপশনে কাঠঠোকরার আয় ${tk(DEV_SHARE_PER_RX, 2)}-এর ${pct(DEALER_COMMISSION_RATE)} আপনার। মাসের শুরুতে পরিশোধ।`,
          `You get ${pct(DEALER_COMMISSION_RATE)} of Kaththokra's ${tk(DEV_SHARE_PER_RX, 2)} per prescription. Paid at the start of each month.`,
        )}
      </p>

      </div>

      <div>
      <div className="mt-6 flex items-center justify-between lg:mt-0">
        <h2 className="font-semibold">{t("সব বিক্রি", "All sales")}</h2>
        <Segmented<Filter>
          label={t("ফিল্টার", "Filter")}
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: t("সব", "All") },
            { value: "paid", label: t("পরিশোধিত", "Paid") },
            { value: "issues", label: t("সমস্যা", "Issues") },
          ]}
        />
      </div>
      <Panel className="mt-3 divide-y divide-line overflow-hidden">
        {list === undefined ? (
          <div className="space-y-2 p-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : list === null ? (
          <div className="space-y-3 p-4">
            <Notice tone="alarm">{t("বিক্রির তালিকা আনা যায়নি। আবার চেষ্টা করুন।", "Couldn't load your sales. Please try again.")}</Notice>
            <RetryButton onClick={() => void loadSales(filter)} />
          </div>
        ) : list.length ? (
          list.map((s) => <SaleRow key={s.ref} s={s} />)
        ) : (
          <EmptyState icon="wallet" title={t("কিছু নেই", "Nothing here")} />
        )}
      </Panel>
      <p className="mt-4 text-sm text-ink-3">
        {t("ব্যর্থ পেমেন্ট বা অভিযোগ থাকা বিক্রিতে কমিশন যোগ হয় না।", "Failed or disputed sales don't earn commission.")}
      </p>
      </div>
      </div>
    </div>
  );
}
