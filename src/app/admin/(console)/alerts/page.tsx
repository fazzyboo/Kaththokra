"use client";

import { useState } from "react";
import { LoadFailed, Loading, useErrorText, useLoad } from "@/components/admin/Load";
import { AdminHeader, Card, Table, Td, Th, statusTone } from "@/components/admin/Shell";
import { Button } from "@/components/ui/Button";
import { Badge, Notice } from "@/components/ui/Display";
import { Chip, Field, Select, TextArea } from "@/components/ui/Form";
import { Icon } from "@/components/ui/Icon";
import type { AlertItem } from "@/lib/admin-types";
import { approveAlert, createAlert, deleteAlert, getAdminAlerts } from "@/lib/api";
import { CROPS, DISEASES, UPAZILAS, disease, upazila } from "@/lib/data";
import { useT } from "@/lib/i18n";
import type { CropId } from "@/lib/types";

/** Admin creates or approves an alert, previews recipients, sends 7–9 AM (SUB-6, SUB-7, SUB-8). */
export default function AdminAlertsPage() {
  const { t, n, date } = useT();
  const errText = useErrorText();
  const res = useLoad(() => getAdminAlerts(), []);
  const items: AlertItem[] = res.data ?? [];
  const setItems = (f: (xs: AlertItem[]) => AlertItem[]) => res.setData((xs) => f(xs ?? []));
  const [error, setError] = useState<string | null>(null);
  /** recipients of the alert just scheduled from the composer */
  const [lastRecipients, setLastRecipients] = useState<number | null>(null);
  const [crop, setCrop] = useState<CropId>("rice");
  const [dis, setDis] = useState("RICE_BLAST");
  const [upzs, setUpzs] = useState<string[]>(["SRJ-ULL"]);
  const [msg, setMsg] = useState(
    "কাঠঠোকরা সতর্কতা: আপনার এলাকায় ধানের ব্লাস্ট দেখা যাচ্ছে। চোখের মতো দাগ দেখলে ছবি দিন বা ১৬১২৩-এ কল করুন। বন্ধ: PD STOP",
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);

  const segments = Math.ceil(msg.length / 70);

  const approve = async (id: string) => {
    setBusy(id);
    setError(null);
    try {
      const done = await approveAlert(id);
      // A suggestion (SUG-…) is saved as a new AL-… alert: replace it.
      setItems((xs) => [done, ...xs.filter((x) => x.id !== id && x.id !== done.id)]);
      setFlash(t("অনুমোদিত। আগামীকাল সকাল ৭টায় পাঠানো হবে।", "Approved. Sends tomorrow at 7 AM."));
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(null);
    }
  };

  const dismiss = async (a: AlertItem) => {
    setError(null);
    // Computed suggestions (SUG-…) are not stored, so there is nothing to delete on the server.
    if (a.id.startsWith("SUG-")) return setItems((xs) => xs.filter((x) => x.id !== a.id));
    setBusy(a.id);
    try {
      await deleteAlert(a.id);
      setItems((xs) => xs.filter((x) => x.id !== a.id));
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(null);
    }
  };

  // Composer: create (status "suggested"), then approve, so it is scheduled for 07:00.
  const create = async () => {
    setBusy("new");
    setError(null);
    try {
      const made = await createAlert({ crop, diseaseCode: dis, upazilas: upzs, message: { bn: msg, en: msg } });
      const done = await approveAlert(made.id);
      setItems((xs) => [done, ...xs.filter((x) => x.id !== done.id)]);
      setLastRecipients(done.recipients);
      setFlash(t(`${n(done.recipients)} জনের জন্য নির্ধারিত, আগামীকাল সকাল ৭–৯টা।`, `Scheduled for ${done.recipients} subscribers, tomorrow 7–9 AM.`));
    } catch (e) {
      setError(errText(e));
      void res.reload(); // the create may have succeeded before the approve failed
    } finally {
      setBusy(null);
    }
  };

  const suggested = items.filter((a) => a.status === "suggested");

  return (
    <div>
      <AdminHeader
        title={t("সতর্কবার্তা", "Alerts")}
        description={t(
          "শুধু REGISTERED গ্রাহকদের কাছে যায়। প্রতি ফসলে সপ্তাহে সর্বোচ্চ ২টি, সকাল ৭–৯টায়।",
          "Goes only to REGISTERED subscribers. At most 2 per crop per week, sent 7–9 AM.",
        )}
      />

      {flash ? (
        <Notice tone="leaf" className="mb-5">
          {flash}
        </Notice>
      ) : null}
      {error ? (
        <Notice tone="alarm" className="mb-5">
          {error}
        </Notice>
      ) : null}
      {res.error ? <LoadFailed className="mb-5 space-y-3" error={res.error} onRetry={() => void res.reload()} /> : null}
      {res.loading ? <Loading className="mb-5 space-y-3" rows={2} /> : null}

      {suggested.length ? (
        <section className="mb-6 space-y-3">
          {suggested.map((a) => (
            <div key={a.id} className="rounded-2xl border border-crest/30 bg-paper p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="flex items-center gap-2 font-semibold">
                    <Icon name="alert" size={18} className="text-crest" />
                    {t("প্রাদুর্ভাব থেকে প্রস্তাবিত", "Suggested from an outbreak")}: {t(disease(a.diseaseCode)?.name ?? { bn: "", en: "" })}
                  </p>
                  <p className="mt-1 text-sm text-ink-2">
                    {a.upazilas.map((u) => t(upazila(u)?.name ?? { bn: u, en: u })).join(", ")}. {a.trigger}
                  </p>
                </div>
                <Badge tone="sun">{t(`${n(a.recipients)} প্রাপক`, `${a.recipients} recipients`)}</Badge>
              </div>
              <p className="mt-3 rounded-xl rounded-tl-sm bg-mist px-4 py-3 text-sm leading-relaxed">{t(a.message)}</p>
              <div className="mt-4 flex gap-2">
                <Button size="sm" icon="check" loading={busy === a.id} onClick={() => approve(a.id)}>
                  {t("অনুমোদন ও নির্ধারণ", "Approve and schedule")}
                </Button>
                <Button size="sm" variant="ghost" disabled={busy === a.id} onClick={() => dismiss(a)}>
                  {t("বাদ দিন", "Dismiss")}
                </Button>
              </div>
            </div>
          ))}
        </section>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1fr_1.2fr]">
        <Card title={t("নতুন সতর্কবার্তা", "New alert")}>
          <div className="space-y-4 px-5 pb-5 pt-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("ফসল", "Crop")} htmlFor="a-crop">
                <Select
                  id="a-crop"
                  size="sm"
                  value={crop}
                  onChange={(e) => {
                    const c = e.target.value as CropId;
                    setCrop(c);
                    setDis(DISEASES.find((d) => d.crop === c && !d.healthy)?.code ?? "");
                  }}
                >
                  {CROPS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {t(c.name)}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label={t("রোগ", "Disease")} htmlFor="a-dis">
                <Select id="a-dis" size="sm" value={dis} onChange={(e) => setDis(e.target.value)}>
                  {DISEASES.filter((d) => d.crop === crop && !d.healthy).map((d) => (
                    <option key={d.code} value={d.code}>
                      {t(d.name)}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label={t("উপজেলা", "Upazilas")}>
              <div className="flex flex-wrap gap-1.5">
                {UPAZILAS.map((u) => (
                  <Chip key={u.code} size="sm" selected={upzs.includes(u.code)} onClick={() => setUpzs((x) => (x.includes(u.code) ? x.filter((y) => y !== u.code) : [...x, u.code]))}>
                    {t(u.name)}
                  </Chip>
                ))}
              </div>
            </Field>
            <Field label={t("বার্তা (কৃষিবিদ-অনুমোদিত টেমপ্লেট)", "Message (agronomist-approved template)")} htmlFor="a-msg" hint={t(`${n(msg.length)} অক্ষর, ${n(segments)}টি SMS অংশ`, `${msg.length} characters, ${segments} SMS segments`)}>
              <TextArea id="a-msg" value={msg} onChange={(e) => setMsg(e.target.value)} />
            </Field>
            <div className="flex items-center justify-between rounded-xl bg-mist px-4 py-3">
              <span className="text-sm text-ink-2">{t("প্রাপক (মিলিয়ে দেখা)", "Recipients (reconciled)")}</span>
              {/* No preview endpoint: the server counts recipients when the alert is scheduled. */}
              <span className="text-xl font-semibold">{lastRecipients !== null ? n(lastRecipients) : "—"}</span>
            </div>
            <Button block icon="send" disabled={upzs.length === 0 || !msg.trim()} loading={busy === "new"} onClick={create}>
              {t("সকাল ৭টায় পাঠান", "Schedule for 7 AM")}
            </Button>
          </div>
        </Card>

        <Card title={t("ইতিহাস", "History")}>
          <Table className="mt-2">
            <thead>
              <tr>
                <Th>ID</Th>
                <Th>{t("রোগ ও এলাকা", "Disease and area")}</Th>
                <Th className="text-right">{t("প্রাপক", "Sent to")}</Th>
                <Th>{t("অবস্থা", "Status")}</Th>
              </tr>
            </thead>
            <tbody>
              {items
                .filter((a) => a.status !== "suggested")
                .map((a) => (
                  <tr key={a.id}>
                    <Td>
                      <span className="block font-medium">{a.id}</span>
                      <span className="text-xs text-ink-3">{date(a.at)}</span>
                    </Td>
                    <Td>
                      {t(disease(a.diseaseCode)?.name ?? { bn: "", en: "" })}
                      <span className="block text-xs text-ink-3">{a.upazilas.map((u) => t(upazila(u)?.name ?? { bn: u, en: u })).join(", ")}</span>
                    </Td>
                    <Td className="text-right tabular-nums">
                      {n(a.recipients)}
                      {a.delivered ? <span className="block text-xs text-ink-3">{t(`${n(a.delivered)} পৌঁছেছে`, `${a.delivered} delivered`)}</span> : null}
                    </Td>
                    <Td>
                      <Badge tone={statusTone(a.status)}>{a.status}</Badge>
                    </Td>
                  </tr>
                ))}
            </tbody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
