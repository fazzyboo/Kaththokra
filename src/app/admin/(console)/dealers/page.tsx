"use client";

import { useState } from "react";
import { LoadFailed, Loading, useErrorText, useLoad } from "@/components/admin/Load";
import { AdminHeader, Card, Table, Td, Th, statusTone } from "@/components/admin/Shell";
import { Button } from "@/components/ui/Button";
import { Badge, EmptyState, Notice } from "@/components/ui/Display";
import type { DealerPinReset, DealerRow } from "@/lib/admin-types";
import { DEALERS_CSV_URL, getAdminDealers, resetDealerPin, setDealerStatus } from "@/lib/api";
import { upazila } from "@/lib/data";
import { useT } from "@/lib/i18n";

const FRAUD_LIMIT = 0.3; // > 30% of charges to the same 5 numbers (SRS DLR-5)

export default function AdminDealersPage() {
  const { t, n, tk, pct } = useT();
  const errText = useErrorText();
  const res = useLoad(() => getAdminDealers(), []);
  const rows: DealerRow[] = res.data ?? [];
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [approved, setApproved] = useState<{ shop: string; smsSent: boolean } | null>(null);
  const [reset, setReset] = useState<(DealerPinReset & { shop: string }) | null>(null);
  const flagged = rows.filter((r) => r.status === "flagged" || r.topFiveShare > FRAUD_LIMIT);
  const pending = rows.filter((r) => r.status === "pending");
  const total = rows.reduce((a, r) => a + r.monthCommission, 0);

  const setStatus = async (id: string, status: DealerRow["status"]) => {
    setBusy(id);
    setError(null);
    setApproved(null);
    try {
      const r = await setDealerStatus(id, status);
      if (r.smsSent !== undefined) setApproved({ shop: rows.find((x) => x.id === id)?.shop ?? id, smsSent: r.smsSent });
      res.setData((rs) => rs?.map((x) => (x.id === r.id ? { ...x, status: r.status } : x)));
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(null);
    }
  };

  const startReset = async (r: DealerRow) => {
    setBusy(r.id);
    setError(null);
    setReset(null);
    try {
      setReset({ ...(await resetDealerPin(r.id)), shop: r.shop });
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <AdminHeader
        title={t("ডিলার", "Dealers")}
        description={t("কমিশন = আমাদের আয়ের ৩০%, প্রতি মাসে Applink-এর বাইরে পরিশোধ।", "Commission = 30% of our share, paid monthly outside Applink.")}
        actions={
          <Button size="sm" variant="secondary" icon="download" onClick={() => window.location.assign(DEALERS_CSV_URL)}>
            {t("কমিশন CSV", "Commission CSV")}
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { k: t("সক্রিয় ডিলার", "Active dealers"), v: n(rows.filter((r) => r.status === "active").length) },
          { k: t("এই মাসে বিক্রি", "Sales this month"), v: n(rows.reduce((a, r) => a + r.monthSales, 0)) },
          { k: t("দেয় কমিশন", "Commission owed"), v: tk(total, 2) },
          { k: t("সন্দেহজনক", "Flagged"), v: n(flagged.length) },
        ].map((s) => (
          <div key={s.k} className="rounded-2xl border border-line bg-paper px-4 py-3.5">
            <p className="text-sm text-ink-3">{s.k}</p>
            <p className="mt-1 text-xl font-semibold">{s.v}</p>
          </div>
        ))}
      </div>

      {error ? (
        <Notice tone="alarm" className="mb-5">
          {error}
        </Notice>
      ) : null}
      {approved ? (
        <Notice tone={approved.smsSent ? "leaf" : "sun"} className="mb-5" title={t(`${approved.shop} অনুমোদিত`, `${approved.shop} approved`)}>
          {approved.smsSent
            ? t("ডিলারকে SMS পাঠানো হয়েছে।", "The dealer was told by SMS.")
            : t("SMS পাঠানো যায়নি। আবার চেষ্টা করা হবে; চাইলে ডিলারকে কল করে জানান।", "The SMS could not be sent. It will be tried again; you can also call the dealer.")}
        </Notice>
      ) : null}
      {reset ? (
        <Notice tone={reset.smsSent ? "leaf" : "sun"} className="mb-5" title={t(`${reset.shop}: পিন বদলানোর কোড ${reset.code}`, `${reset.shop}: PIN reset code ${reset.code}`)}>
          <p>
            {reset.smsSent
              ? t(`কোডটি ${reset.msisdn} নম্বরে SMS করা হয়েছে।`, `The code was sent by SMS to ${reset.msisdn}.`)
              : t(`SMS পাঠানো যায়নি। ${reset.msisdn} নম্বরে কল করে কোডটি দিন।`, `The SMS could not be sent. Call ${reset.msisdn} and read out the code.`)}{" "}
            {t("২৪ ঘণ্টা চলবে। অন্য কোনো নম্বর থেকে কেউ চাইলে কোডটি দেবেন না।", "Valid for 24 hours. Never give the code to someone who asks from another number.")}
          </p>
          <Button size="sm" variant="secondary" className="mt-3" onClick={() => setReset(null)}>
            {t("বন্ধ করুন", "Close")}
          </Button>
        </Notice>
      ) : null}
      {pending.length ? (
        <Notice tone="sun" className="mb-5" title={t(`${n(pending.length)}টি দোকান অনুমোদনের অপেক্ষায়`, `${pending.length} waiting for approval`)}>
          {t("নম্বরটি যাচাই করা নয়। অনুমোদনের আগে কল করে দোকান নিশ্চিত করুন।", "The number is not verified. Call the shop to confirm before you approve.")}
        </Notice>
      ) : null}
      {flagged.length ? (
        <Notice tone="alarm" className="mb-5" title={t("প্রতারণার সম্ভাবনা", "Possible fraud")}>
          {t(
            `${flagged.map((f) => f.shop).join(", ")}: চার্জের ${pct(FRAUD_LIMIT)}-এর বেশি একই ৫টি নম্বরে। পরিশোধের আগে দেখুন।`,
            `${flagged.map((f) => f.shop).join(", ")}: over ${pct(FRAUD_LIMIT)} of charges go to the same 5 numbers. Review before payout.`,
          )}
        </Notice>
      ) : null}

      {res.error ? (
        <LoadFailed error={res.error} onRetry={() => void res.reload()} />
      ) : res.loading ? (
        <Loading rows={4} />
      ) : rows.length === 0 ? (
        <EmptyState icon="store" title={t("এখনো কোনো ডিলার নেই", "No dealers yet")} />
      ) : (
      <Card>
        <Table>
          <thead>
            <tr>
              <Th>{t("দোকান", "Shop")}</Th>
              <Th>{t("উপজেলা", "Upazila")}</Th>
              <Th className="text-right">{t("নির্ণয়", "Diagnoses")}</Th>
              <Th className="text-right">{t("বিক্রি", "Sales")}</Th>
              <Th className="text-right">{t("কমিশন", "Commission")}</Th>
              <Th className="text-right">{t("একই ৫ নম্বর", "Same 5 numbers")}</Th>
              <Th>{t("অবস্থা", "Status")}</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <Td>
                  <span className="block font-medium">{r.shop}</span>
                  <span className="text-xs text-ink-3">
                    {r.id}, {r.msisdn}
                  </span>
                </Td>
                <Td>{t(upazila(r.upazila)?.name ?? { bn: r.upazila, en: r.upazila })}</Td>
                <Td className="text-right tabular-nums">{n(r.diagnoses)}</Td>
                <Td className="text-right tabular-nums">{n(r.monthSales)}</Td>
                <Td className="text-right tabular-nums">{tk(r.monthCommission, 2)}</Td>
                <Td className={r.topFiveShare > FRAUD_LIMIT ? "text-right font-semibold text-alarm tabular-nums" : "text-right tabular-nums text-ink-2"}>{pct(r.topFiveShare)}</Td>
                <Td>
                  <Badge tone={r.status === "pending" ? "sun" : statusTone(r.status)}>{r.status}</Badge>
                </Td>
                <Td className="text-right">
                  {r.status === "pending" ? (
                    <span className="inline-flex gap-1.5">
                      <Button size="sm" loading={busy === r.id} onClick={() => setStatus(r.id, "active")}>
                        {t("অনুমোদন", "Approve")}
                      </Button>
                      <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => setStatus(r.id, "paused")}>
                        {t("বাতিল", "Reject")}
                      </Button>
                      <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => startReset(r)}>
                        {t("পিন রিসেট", "Reset PIN")}
                      </Button>
                    </span>
                  ) : r.status !== "paused" ? (
                    <span className="inline-flex gap-1.5">
                      <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => startReset(r)}>
                        {t("পিন রিসেট", "Reset PIN")}
                      </Button>
                      <Button size="sm" variant="ghost" loading={busy === r.id} onClick={() => setStatus(r.id, "paused")}>
                        {t("স্থগিত", "Pause")}
                      </Button>
                    </span>
                  ) : (
                    <Button size="sm" variant="ghost" loading={busy === r.id} onClick={() => setStatus(r.id, "active")}>
                      {t("চালু", "Activate")}
                    </Button>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      )}
    </div>
  );
}
