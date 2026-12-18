"use client";

import Link from "next/link";
import { LoadFailed, Loading, useLoad } from "@/components/admin/Load";
import { AdminHeader, Card } from "@/components/admin/Shell";
import { BarChart, HBars, Legend, LineChart } from "@/components/charts/Charts";
import { LinkButton } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Display";
import { Icon } from "@/components/ui/Icon";
import { canAccess } from "@/lib/admin-types";
import type { AlertItem } from "@/lib/admin-types";
import { getAdminAlerts, getAdminCounts, getAdminKpis } from "@/lib/api";
import { useConfig } from "@/lib/config";
import { disease, upazila } from "@/lib/data";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/session";

export default function AdminDashboard() {
  const { t, n, tk, pct, dm } = useT();
  const { admin } = useSession();
  const { priceRx } = useConfig();
  const canAlerts = canAccess(admin?.role, "/admin/alerts");
  const canReview = canAccess(admin?.role, "/admin/review");
  const main = useLoad(() => getAdminKpis(14), []);
  // Banners are extras: a failure (or a role without access) just hides them.
  const extras = useLoad(async () => {
    const [counts, alerts] = await Promise.all([
      canReview ? getAdminCounts().catch(() => null) : Promise.resolve(null),
      canAlerts ? getAdminAlerts().catch(() => [] as AlertItem[]) : Promise.resolve([] as AlertItem[]),
    ]);
    return { openReview: counts?.openReviews ?? 0, suggested: alerts.find((a) => a.status === "suggested") };
  }, [canAlerts, canReview]);

  const header = (
    <AdminHeader
      title={t("ড্যাশবোর্ড", "Dashboard")}
      description={t("গত ১৪ দিন, সব চ্যানেল। সংখ্যাগুলো পেমেন্ট খাতার সাথে মেলে।", "Last 14 days, all channels. Figures reconcile with the payment ledger.")}
      actions={
        canAccess(admin?.role, "/admin/live-log") ? (
          <LinkButton href="/admin/live-log" variant="secondary" size="sm" icon="activity">
            {t("লাইভ লগ", "Live log")}
          </LinkButton>
        ) : undefined
      }
    />
  );

  if (main.error)
    return (
      <div>
        {header}
        <LoadFailed error={main.error} onRetry={() => void main.reload()} />
      </div>
    );
  if (!main.data)
    return (
      <div>
        {header}
        <Loading rows={4} />
      </div>
    );

  const { kpis: k, daily: DAILY, subscribers: SUBSCRIBERS, revenueShare: REVENUE_SHARE } = main.data;
  const labels = main.data.labels.map((d) => dm(d));
  const revenue = DAILY.paid.map((p) => p * priceRx + Math.round((SUBSCRIBERS.total * SUBSCRIBERS.priceMonthly) / 30));
  const openReview = extras.data?.openReview ?? 0;
  const suggested = extras.data?.suggested;

  const tiles = [
    { label: t("রোগ নির্ণয়", "Diagnoses"), value: n(k.diagnoses), sub: t(`নিশ্চিত ${pct(k.confidentShare)}`, `${pct(k.confidentShare)} confident`) },
    { label: t("প্রেসক্রিপশন বিক্রি", "Prescriptions sold"), value: n(k.paid), sub: t(`নিশ্চিত ফলের ${pct(k.unlockConversion)}`, `${pct(k.unlockConversion)} of confident results`) },
    { label: t("চার্জ সফল", "Charge success"), value: pct(k.chargeSuccess, 1), sub: t("কোড চাওয়া থেকে পরিশোধ", "Code requested to paid") },
    { label: t("SMS পৌঁছেছে", "SMS delivered"), value: pct(k.dlrRate, 1), sub: t("ডেলিভারি রিপোর্ট অনুযায়ী", "Per delivery reports") },
    { label: t("মোট আয়", "Gross revenue"), value: tk(k.gross), sub: t(`আমাদের অংশ ${tk(k.ourShare)} (${pct(REVENUE_SHARE)} ধরে)`, `Our share ${tk(k.ourShare)} (at ${pct(REVENUE_SHARE)})`) },
    { label: t("সতর্কবার্তা গ্রাহক", "Alert subscribers"), value: n(SUBSCRIBERS.total), sub: t(`এই সপ্তাহে +${n(SUBSCRIBERS.newThisWeek)}, −${n(SUBSCRIBERS.churnThisWeek)}`, `+${SUBSCRIBERS.newThisWeek} / −${SUBSCRIBERS.churnThisWeek} this week`) },
  ];

  return (
    <div>
      {header}

      {(openReview > 0 || suggested) && (
        <div className="mb-6 grid gap-3 md:grid-cols-2">
          {suggested ? (
            <Link href="/admin/alerts" className="flex items-start gap-3 rounded-2xl border border-crest/25 bg-crest-50 px-4 py-3.5 hover:border-crest/50">
              <Icon name="alert" size={20} className="mt-0.5 shrink-0 text-crest" />
              <span className="text-sm">
                <span className="block font-semibold text-ink">
                  {t(`প্রাদুর্ভাবের সম্ভাবনা: ${disease(suggested.diseaseCode)?.name.bn}`, `Possible outbreak: ${disease(suggested.diseaseCode)?.name.en}`)}
                </span>
                <span className="text-ink-2">
                  {suggested.upazilas.map((u) => t(upazila(u)?.name ?? { bn: u, en: u })).join(", ")}. {t("সতর্কবার্তা অনুমোদনের অপেক্ষায়।", "Alert waiting for approval.")}
                </span>
              </span>
            </Link>
          ) : null}
          {openReview ? (
            <Link href="/admin/review" className="flex items-start gap-3 rounded-2xl border border-line bg-paper px-4 py-3.5 hover:border-line-2">
              <Icon name="eye" size={20} className="mt-0.5 shrink-0 text-ink-2" />
              <span className="text-sm">
                <span className="block font-semibold text-ink">{t(`${n(openReview)}টি কেস রিভিউর অপেক্ষায়`, `${openReview} cases waiting for review`)}</span>
                <span className="text-ink-2">{t("অনিশ্চিত ফল ও অভিযোগ", "Uncertain results and disputes")}</span>
              </span>
            </Link>
          ) : null}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-2xl border border-line bg-paper px-4 py-4">
            <p className="text-sm text-ink-3">{tile.label}</p>
            <p className="mt-1.5 text-[1.6rem] font-semibold leading-none tracking-tight">{tile.value}</p>
            <p className="mt-2 text-xs text-ink-3">{tile.sub}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title={t("দৈনিক রোগ নির্ণয়", "Daily diagnoses")}
          action={
            <Legend
              items={[
                { name: t("নিশ্চিত", "Confident"), color: "var(--color-series-1)" },
                { name: t("অনিশ্চিত", "Uncertain"), color: "var(--color-series-2)" },
              ]}
            />
          }
        >
          <div className="px-3 pb-3 pt-2">
            <LineChart
              labels={labels}
              format={(v) => n(v)}
              series={[
                { name: t("নিশ্চিত", "Confident"), values: DAILY.confident, color: "var(--color-series-1)" },
                { name: t("অনিশ্চিত", "Uncertain"), values: DAILY.uncertain, color: "var(--color-series-2)" },
              ]}
            />
          </div>
        </Card>

        <Card title={t("পেমেন্ট ফানেল", "Payment funnel")}>
          <div className="px-5 pb-5 pt-4">
            <HBars
              format={(v) => n(v)}
              rows={[
                { label: t("নিশ্চিত ফল", "Confident results"), value: k.confident },
                { label: t("আনলক চাপা", "Tapped unlock"), value: DAILY.unlockTaps.reduce((a, b) => a + b, 0) },
                { label: t("পরিশোধিত", "Paid (S1000)"), value: k.paid },
                { label: t("SMS পৌঁছেছে", "SMS delivered"), value: DAILY.delivered.reduce((a, b) => a + b, 0) },
              ]}
            />
            <p className="mt-4 text-xs text-ink-3">{t("অনিশ্চিত ফলে পেমেন্ট বোতাম দেখানো হয় না।", "Uncertain results never show a pay button.")}</p>
          </div>
        </Card>

        <Card className="xl:col-span-2" title={t("দৈনিক মোট আয়", "Daily gross revenue")}>
          <div className="px-3 pb-3 pt-2">
            <BarChart name={t("মোট আয়", "Gross")} values={revenue} labels={labels} format={(v) => tk(v)} />
          </div>
        </Card>

        <Card title={t("চ্যানেল অনুযায়ী", "By channel")}>
          <div className="px-5 pb-5 pt-4">
            <HBars
              color="var(--color-ink-2)"
              format={(v) => n(v)}
              rows={[
                { label: t("ওয়েব অ্যাপ", "Web app"), value: k.channels.web, note: pct(k.diagnoses ? k.channels.web / k.diagnoses : 0) },
                { label: "USSD", value: k.channels.ussd, note: pct(k.diagnoses ? k.channels.ussd / k.diagnoses : 0) },
                { label: t("ডিলার", "Dealer"), value: k.channels.dealer, note: pct(k.diagnoses ? k.channels.dealer / k.diagnoses : 0) },
              ]}
            />
            <div className="mt-5 flex items-center gap-2 border-t border-line pt-4 text-sm">
              <Badge tone="leaf">USSD</Badge>
              <span className="text-ink-2">{t("বাটন ফোনের কৃষক দ্বিতীয় বড় চ্যানেল", "Button-phone farmers are the second-largest channel")}</span>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
