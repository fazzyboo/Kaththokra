"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SaleRow } from "@/components/dealer/SaleRow";
import { RetryButton } from "@/components/diagnosis/DiagnosisResult";
import { LinkButton } from "@/components/ui/Button";
import { EmptyState, Notice, Panel, SectionTitle, Skeleton } from "@/components/ui/Display";
import { Icon } from "@/components/ui/Icon";
import { upazila } from "@/lib/data";
import { getDealerSales, getDealerStats } from "@/lib/api";
import type { DealerStats } from "@/lib/api";
import type { DealerSale } from "@/lib/dealer-data";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/session";

export default function DealerHomePage() {
  const { t, n, tk, d } = useT();
  const { dealer } = useSession();
  const [hover, setHover] = useState<number | null>(null);
  const [stats, setStats] = useState<DealerStats | null>(null);
  const [sales, setSales] = useState<DealerSale[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    setStats(null);
    setSales(null);
    try {
      const [st, sl] = await Promise.all([getDealerStats(), getDealerSales("all")]);
      setStats(st);
      setSales(sl);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    if (dealer) void load();
  }, [dealer, load]);

  if (!dealer) return null;
  const u = upazila(dealer.upazila);
  const daily = stats?.daily ?? [];
  const max = Math.max(1, ...daily);

  return (
    <div className="pt-6">
      <p className="text-ink-2">{u ? `${t(u.name)}, ${t(u.district)}` : null}</p>
      <h1 className="font-display text-[2rem] leading-tight">{dealer.shopName}</h1>

      <Link
        href="/dealer/diagnose"
        className="mt-5 flex items-center gap-4 rounded-sheet bg-leaf-600 px-5 py-5 text-white hover:bg-leaf-700"
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/15">
          <Icon name="camera" size={28} />
        </span>
        <span className="flex-1">
          <span className="block text-xl font-semibold">{t("কৃষকের জন্য নির্ণয়", "Diagnose for a farmer")}</span>
          <span className="block text-sm text-white/80">{t("কৃষকের পাতার ছবি তুলুন", "Photograph the farmer's leaf")}</span>
        </span>
        <Icon name="chevronRight" />
      </Link>

      {failed ? (
        <div className="mt-5 space-y-3">
          <Notice tone="alarm">{t("হিসাব আনা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Couldn't load your sales. Check your internet and try again.")}</Notice>
          <RetryButton onClick={() => void load()} />
        </div>
      ) : !stats || !sales ? (
        <div className="mt-5 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : (
        <div className="lg:mt-6 lg:grid lg:grid-cols-2 lg:items-start lg:gap-8">
      <div>
      <div className="mt-5 grid grid-cols-2 gap-3 lg:mt-0">
        <Panel className="px-4 py-4">
          <p className="text-sm text-ink-3">{t("আজ", "Today")}</p>
          <p className="mt-1 text-2xl font-semibold">{tk(stats.todayCommission, 2)}</p>
          <p className="text-sm text-ink-2">{t(`${n(stats.todaySales)}টি প্রেসক্রিপশন`, `${stats.todaySales} prescriptions`)}</p>
        </Panel>
        <Panel className="px-4 py-4">
          <p className="text-sm text-ink-3">{t("এই মাস", "This month")}</p>
          <p className="mt-1 text-2xl font-semibold">{tk(stats.monthCommission, 2)}</p>
          <p className="text-sm text-ink-2">{t(`${n(stats.monthSales)}টি প্রেসক্রিপশন`, `${stats.monthSales} prescriptions`)}</p>
        </Panel>
      </div>

      <Panel className="mt-3 px-4 pb-3 pt-4">
        <div className="flex items-baseline justify-between">
          <p className="text-sm font-medium">{t("গত ১৪ দিনের বিক্রি", "Sales, last 14 days")}</p>
          <p className="text-xs text-ink-3">{hover !== null ? t(`${n(daily[hover])}টি, ${d(String(13 - hover))} দিন আগে`, `${daily[hover]} sold, ${13 - hover}d ago`) : t("দিন অনুযায়ী", "per day")}</p>
        </div>
        <div className="mt-3 flex h-16 items-end gap-1 lg:h-28" onMouseLeave={() => setHover(null)}>
          {daily.map((v, i) => (
            <button
              key={i}
              type="button"
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              aria-label={t(`${n(v)}টি, ${d(String(13 - i))} দিন আগে`, `${v} sold, ${13 - i} days ago`)}
              className="flex h-full flex-1 items-end"
            >
              <span
                className={i === daily.length - 1 || hover === i ? "w-full rounded-t bg-leaf-600" : "w-full rounded-t bg-leaf-200"}
                style={{ height: `${Math.max(4, (v / max) * 100)}%` }}
              />
            </button>
          ))}
        </div>
      </Panel>

      </div>

      <section className="mt-7 lg:mt-0">
        <SectionTitle
          action={
            <Link href="/dealer/sales" className="text-sm text-leaf-700">
              {t("সব দেখুন", "See all")}
            </Link>
          }
        >
          {t("সাম্প্রতিক বিক্রি", "Recent sales")}
        </SectionTitle>
        <Panel className="divide-y divide-line overflow-hidden">
          {sales.length ? (
            sales.slice(0, 3).map((s) => <SaleRow key={s.ref} s={s} />)
          ) : (
            <EmptyState icon="wallet" title={t("এখনো কোনো বিক্রি নেই", "No sales yet")} />
          )}
        </Panel>
      </section>
        </div>
      )}

      <Panel className="mt-7 flex items-center gap-4 px-4 py-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-mist text-ink-2">
          <Icon name="printer" size={22} />
        </span>
        <div className="flex-1">
          <p className="font-medium">{t("দোকানের পোস্টার", "Shop poster")}</p>
          <p className="text-sm text-ink-3">{t("USSD কোড ও অ্যাপের QR সহ", "With the USSD code and app QR")}</p>
        </div>
        <LinkButton href="/dealer/profile#poster" size="sm" variant="secondary">
          {t("দেখুন", "View")}
        </LinkButton>
      </Panel>
    </div>
  );
}
