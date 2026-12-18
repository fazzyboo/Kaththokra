"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { LoadFailed, Loading, useErrorText, useLoad } from "@/components/admin/Load";
import { AdminHeader, Card } from "@/components/admin/Shell";
import { CandidateList } from "@/components/diagnosis/Confidence";
import { useParamId } from "@/components/diagnosis/DiagnosisResult";
import { Button } from "@/components/ui/Button";
import { Badge, EmptyState, KeyValue, Notice } from "@/components/ui/Display";
import { Field, Select, TextArea } from "@/components/ui/Form";
import { Icon } from "@/components/ui/Icon";
import { decideReview, getReview } from "@/lib/api";
import { DISEASES, cropName, disease, upazila } from "@/lib/data";
import { useT } from "@/lib/i18n";

export default function ReviewDetailPage() {
  const params = useParams<{ id: string }>();
  const id = useParamId(params?.id);
  const { t, date } = useT();
  const errText = useErrorText();
  const res = useLoad(() => getReview(id), [id]);
  const detail = res.data;
  const item = detail?.item;
  const [verdict, setVerdict] = useState("");
  const [reply, setReply] = useState("");
  const [useForTraining, setUseForTraining] = useState(true);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const done = item?.status === "done";

  // Prefill the form once the case loads.
  useEffect(() => {
    if (!detail) return;
    setVerdict(detail.item.verdict ?? detail.item.top3[0]?.code ?? "");
    setReply(detail.reply ?? "");
    setUseForTraining(detail.useForTraining);
  }, [detail]);

  if (res.error) return <LoadFailed error={res.error} onRetry={() => void res.reload()} />;
  if (res.loading) return <Loading rows={4} />;

  if (!detail || !item)
    return (
      <EmptyState
        icon="eye"
        title={t("কেস পাওয়া যায়নি", "Case not found")}
        action={
          <Link href="/admin/review" className="text-leaf-700 underline">
            {t("সারিতে ফিরুন", "Back to queue")}
          </Link>
        }
      />
    );

  const u = upazila(item.upazila);
  const submit = async () => {
    setBusy(true);
    setSubmitError(null);
    try {
      const r = await decideReview(item.id, { verdict, useForTraining, ...(reply.trim() ? { reply: reply.trim() } : {}) });
      res.setData(r);
    } catch (e) {
      setSubmitError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <Link href="/admin/review" className="mb-3 inline-flex items-center gap-1 text-sm text-ink-2 hover:text-ink">
        <Icon name="chevronLeft" size={16} />
        {t("রিভিউ সারি", "Review queue")}
      </Link>
      <AdminHeader
        title={item.id}
        description={`${t(cropName(item.crop))}, ${u ? `${t(u.name)}, ${t(u.district)}` : item.upazila}. ${date(item.at, true)}`}
        actions={item.kind === "dispute" ? <Badge tone="crest">{t("অভিযোগ", "Dispute")}</Badge> : <Badge tone="sun">{t("অনিশ্চিত", "Uncertain")}</Badge>}
      />

      <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div className="space-y-6">
          <Card>
            {detail.image ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={detail.image} alt={t("কৃষকের পাঠানো পাতার ছবি", "Leaf photo sent by the farmer")} className="aspect-[4/3] w-full rounded-t-2xl object-cover" />
                <p className="px-5 py-3 text-xs text-ink-3">
                  {t(`১০২৪ px, EXIF মুছে ফেলা। কৃষক: ${detail.farmer}`, `1024 px, EXIF removed. Farmer: ${detail.farmer}`)}
                </p>
              </>
            ) : (
              <p className="px-5 py-8 text-center text-sm text-ink-3">
                {t("ছবিটি আর রাখা নেই (অনুমতি ছাড়া ৭ দিন রাখা হয়)।", "The photo is no longer kept (7 days without consent).")}
              </p>
            )}
          </Card>
          <Card title={t("মডেলের অনুমান", "Model's guess")}>
            <div className="px-5 pb-5 pt-3">
              <CandidateList items={item.top3.map((c) => ({ name: t(disease(c.code)?.name ?? { bn: c.code, en: c.code }), p: c.p }))} />
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          {item.answers || item.note ? (
            <Card title={t("কৃষক যা বলেছেন", "What the farmer said")}>
              <div className="px-5 pb-4">
                <KeyValue
                  rows={[
                    ...(item.answers ?? []).map((a, i) => ({ k: t(`প্রশ্ন ${i + 1}`, `Question ${i + 1}`), v: a })),
                    ...(item.note ? [{ k: t("নোট", "Note"), v: item.note }] : []),
                  ]}
                />
              </div>
            </Card>
          ) : null}

          <Card title={t("আপনার রায়", "Your verdict")}>
            <div className="space-y-4 px-5 pb-5 pt-3">
              {done ? (
                <Notice tone="leaf" title={t("রায় পাঠানো হয়েছে", "Verdict sent")}>
                  {detail.reply
                    ? t("কৃষককে SMS গেছে।", "The farmer got an SMS.")
                    : t("কৃষককে কোনো SMS পাঠানো হয়নি।", "No SMS was sent to the farmer.")}{" "}
                  {detail.useForTraining
                    ? t("লেবেল প্রশিক্ষণ সেটে যোগ হয়েছে।", "The label was added to the training set.")
                    : t("লেবেল প্রশিক্ষণে ব্যবহার হবে না।", "The label won't be used for training.")}
                  {item.verdict ? (
                    <span className="mt-1 block">
                      {t("রায়", "Verdict")}: {t(disease(item.verdict)?.name ?? { bn: item.verdict, en: item.verdict })}
                      {detail.reviewedBy ? `, ${detail.reviewedBy}` : ""}
                    </span>
                  ) : null}
                </Notice>
              ) : (
                <>
                  <Field label={t("রোগ", "Disease")} htmlFor="verdict">
                    <Select id="verdict" size="sm" value={verdict} onChange={(e) => setVerdict(e.target.value)}>
                      {DISEASES.filter((d) => d.crop === item.crop).map((d) => (
                        <option key={d.code} value={d.code}>
                          {t(d.name)}
                        </option>
                      ))}
                      <option value="OUT_OF_SCOPE">{t("আমাদের তালিকার বাইরে", "Not in our list")}</option>
                      <option value="NOT_A_LEAF">{t("পাতা নয় / অস্পষ্ট", "Not a leaf / unclear")}</option>
                    </Select>
                  </Field>
                  <Field label={t("কৃষককে SMS (ঐচ্ছিক)", "SMS to the farmer (optional)")} htmlFor="reply" hint={t("খালি রাখলে কৃষককে কোনো SMS যাবে না", "Leave empty to send no SMS")}>
                    <TextArea id="reply" value={reply} onChange={(e) => setReply(e.target.value)} maxLength={300} />
                  </Field>
                  <label className="flex items-center gap-2 text-sm text-ink-2">
                    <input type="checkbox" className="h-4 w-4 accent-leaf-600" checked={useForTraining} onChange={(e) => setUseForTraining(e.target.checked)} />
                    {t("প্রশিক্ষণের লেবেল হিসেবে রাখুন", "Keep as a training label")}
                  </label>
                  {item.kind === "dispute" ? (
                    <Notice tone="sun">{t("অভিযোগ: ফেরত দিতে পেমেন্ট খাতায় যান।", "Dispute: to refund, open the payment ledger.")}</Notice>
                  ) : null}
                  {submitError ? <Notice tone="alarm">{submitError}</Notice> : null}
                  <Button block icon={submitError ? "refresh" : "send"} loading={busy} disabled={!verdict} onClick={submit}>
                    {submitError ? t("আবার চেষ্টা করুন", "Try again") : t("রায় পাঠান", "Send verdict")}
                  </Button>
                </>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
