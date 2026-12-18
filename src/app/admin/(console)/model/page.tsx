"use client";

import { LoadFailed, Loading, useLoad } from "@/components/admin/Load";
import { AdminHeader, Card, Table, Td, Th } from "@/components/admin/Shell";
import { Badge, EmptyState, KeyValue } from "@/components/ui/Display";
import { getModelInfo } from "@/lib/api";
import { cn } from "@/lib/cn";
import { disease } from "@/lib/data";
import { useT } from "@/lib/i18n";

/** AI model: the Gemini model in use, its fallback, the prompt version and the last field evaluation. */
export default function ModelPage() {
  const { t, n, pct, date } = useT();
  const res = useLoad(() => getModelInfo(), []);
  const m = res.data;
  const ev = m?.lastEval ?? null;

  const metric = (label: string, v: string, hint: string, good: boolean) => (
    <div className="rounded-2xl border border-line bg-paper px-4 py-3.5">
      <p className="text-sm text-ink-3">{label}</p>
      <p className={cn("mt-1 text-xl font-semibold", good ? "text-ink" : "text-alarm")}>{v}</p>
      <p className="text-xs text-ink-3">{hint}</p>
    </div>
  );

  return (
    <div>
      <AdminHeader
        title={t("এআই মডেল", "AI model")}
        description={t(
          "পাতার ছবি Google Gemini দেখে; আমাদের প্রম্পট ও নিশ্চয়তার সীমা ঠিক করে কোন ফল নিশ্চিত। মেট্রিক আমাদের নিজেদের মাঠের ছবিতে।",
          "Leaf photos are read by Google Gemini; our prompt and the confidence gate decide which results are confident. Metrics are on our own field photos.",
        )}
        actions={m ? <Badge tone={m.mode === "live" ? "leaf" : "sun"}>{m.mode === "live" ? t("লাইভ", "Live") : t("মক মোড", "Mock mode")}</Badge> : undefined}
      />

      {res.error ? (
        <LoadFailed error={res.error} onRetry={() => void res.reload()} />
      ) : !m ? (
        <Loading rows={3} />
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            {ev ? (
              <>
                {metric(t("নির্ভুলতা", "Accuracy"), pct(ev.accuracy, 1), t(`${n(ev.n)}টি ছবিতে`, `on ${ev.n} photos`), ev.accuracy >= 0.85)}
                {metric(t("কভারেজ", "Coverage"), ev.coverage !== undefined ? pct(ev.coverage) : "—", t(`${pct(ev.gate ?? m.gate)} সীমার উপরে`, `above the ${pct(ev.gate ?? m.gate)} gate`), true)}
                {metric(t("সীমায় নির্ভুলতা", "Accuracy at gate"), ev.accAtGate !== undefined ? pct(ev.accAtGate) : "—", t("নিশ্চিত ফলগুলোর মধ্যে", "among confident results"), (ev.accAtGate ?? 1) >= 0.9)}
                {metric(t("আবার তুলতে বলা", "Asked to retake"), ev.retake !== undefined ? pct(ev.retake) : "—", t("ঝাপসা বা পাতা নয়", "blurry or not a leaf"), true)}
              </>
            ) : null}
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <Card title={t("চলতি কনফিগারেশন", "Current setup")}>
              <div className="px-5 pb-4 pt-1">
                <KeyValue
                  rows={[
                    { k: t("লাইভ মডেল", "Live model"), v: <span className="font-mono text-xs">{m.live || "—"}</span> },
                    { k: t("বিকল্প মডেল", "Fallback model"), v: <span className="font-mono text-xs">{m.fallback ?? "—"}</span> },
                    { k: t("প্রম্পট সংস্করণ", "Prompt version"), v: <span className="font-mono text-xs">v{m.promptVersion}</span> },
                    { k: t("নিশ্চয়তার সীমা", "Confidence gate"), v: pct(m.gate) },
                    {
                      k: t("শেষ মূল্যায়ন", "Last evaluation"),
                      v: ev ? `${date(ev.at, true)} · ${ev.model}, prompt ${ev.promptVersion}` : t("এখনো হয়নি", "None yet"),
                    },
                  ]}
                />
                <p className="mt-3 text-xs text-ink-3">
                  {t(
                    "মডেল বদলাতে সার্ভারের GEMINI_MODEL / GEMINI_FALLBACK_MODEL বদলান; মূল্যায়ন চালাতে scripts/eval-gemini.ts।",
                    "To change models, set GEMINI_MODEL / GEMINI_FALLBACK_MODEL on the server; run scripts/eval-gemini.ts to evaluate.",
                  )}
                </p>
              </div>
            </Card>

            <Card title={t("শ্রেণি অনুযায়ী", "Per class")}>
              {ev && ev.perClass.length ? (
                <Table className="mt-2">
                  <thead>
                    <tr>
                      <Th>{t("শ্রেণি", "Class")}</Th>
                      <Th className="text-right">{t("ছবি", "Images")}</Th>
                      <Th className="text-right">{t("প্রিসিশন", "Precision")}</Th>
                      <Th className="text-right">{t("রিকল", "Recall")}</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {ev.perClass.map((c) => (
                      <tr key={c.code}>
                        <Td>{t(disease(c.code)?.name ?? { bn: c.code, en: c.code })}</Td>
                        <Td className="text-right tabular-nums">{n(c.n)}</Td>
                        <Td className={cn("text-right tabular-nums", c.precision < 0.8 && "text-sun")}>{c.precision.toFixed(2)}</Td>
                        <Td className={cn("text-right tabular-nums", c.recall < 0.8 && "text-sun")}>{c.recall.toFixed(2)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              ) : (
                <div className="px-5 pb-5">
                  <EmptyState icon="cpu" title={t("এখনো কোনো মূল্যায়ন নেই", "No evaluation yet")} body={t("scripts/eval-gemini.ts চালালে এখানে দেখাবে।", "Run scripts/eval-gemini.ts to see results here.")} />
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
