"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { LoadFailed, Loading, useErrorText, useLoad } from "@/components/admin/Load";
import { AdminHeader, Card, Table, Td, Th } from "@/components/admin/Shell";
import { Button } from "@/components/ui/Button";
import { Badge, EmptyState, Notice } from "@/components/ui/Display";
import { Checkbox, Field, Select, TextArea, TextInput } from "@/components/ui/Form";
import { addPackage, deletePackage, getAdminPackages, updatePackage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { PACKAGE_KINDS, PACKAGE_MAX_FEATURES, PACKAGE_PERIODS } from "@/lib/package-types";
import type { PackageInput, PackageKind, PackagePeriod, PackageRow } from "@/lib/package-types";

const KIND: Record<PackageKind, { bn: string; en: string }> = {
  prescription: { bn: "প্রেসক্রিপশন (বিল হয়)", en: "Prescription (billed)" },
  alerts: { bn: "মাসিক সতর্কবার্তা (বিল হয়)", en: "Monthly alerts (billed)" },
  free: { bn: "বিনামূল্যের সেবা", en: "Free service" },
  soon: { bn: "শীঘ্রই আসছে (কেনা যায় না)", en: "Coming soon (can't be bought)" },
};
const PERIOD: Record<PackagePeriod, { bn: string; en: string }> = {
  once: { bn: "এককালীন", en: "One time" },
  month: { bn: "প্রতি মাস", en: "Per month" },
  season: { bn: "প্রতি মৌসুম", en: "Per season" },
};

/** Packages on the farmer page /packages. */
export default function AdminPackagesPage() {
  const { t, tk, n } = useT();
  const errorText = useErrorText();
  const res = useLoad(() => getAdminPackages(), []);
  const [editing, setEditing] = useState<PackageRow | "new" | null>(null);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const rows = res.data ?? [];

  const run = async (id: string, fn: () => Promise<void>) => {
    setError("");
    setBusyId(id);
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusyId("");
    }
  };
  const sorted = (list: PackageRow[]) => [...list].sort((a, b) => a.order - b.order);

  return (
    <div>
      <AdminHeader
        title={t("প্যাকেজ", "Packages")}
        description={t("কৃষকের প্যাকেজ পাতায় যা দেখায়। বিল হয় এমন প্যাকেজের দাম সেটিংস থেকে আসে।", "What the farmers' Packages page shows. Billed packages take their price from Settings.")}
        actions={
          editing ? null : (
            <Button icon="plus" onClick={() => setEditing("new")}>
              {t("নতুন প্যাকেজ", "Add package")}
            </Button>
          )
        }
      />

      {editing ? (
        <PackageForm
          key={editing === "new" ? "new" : editing.id}
          initial={editing === "new" ? null : editing}
          nextOrder={rows.length ? Math.min(999, Math.max(...rows.map((r) => r.order)) + 1) : 1}
          onClose={() => setEditing(null)}
          onSaved={(row) => {
            res.setData((list) => sorted([...(list ?? []).filter((r) => r.id !== row.id), row]));
            setEditing(null);
          }}
        />
      ) : null}

      {error ? (
        <Notice tone="alarm" className="mb-5">
          {error}
        </Notice>
      ) : null}
      {res.error ? <LoadFailed error={res.error} onRetry={() => void res.reload()} /> : null}
      {res.loading ? <Loading rows={3} /> : null}

      {res.data ? (
        <Card>
          {rows.length === 0 ? (
            <EmptyState icon="wallet" title={t("এখনো কোনো প্যাকেজ নেই", "No packages yet")} body={t("প্রথমটি যোগ করুন।", "Add the first one.")} />
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>{t("ক্রম", "Order")}</Th>
                  <Th>{t("নাম", "Name")}</Th>
                  <Th>{t("ধরন", "Type")}</Th>
                  <Th>{t("দাম", "Price")}</Th>
                  <Th>{t("অবস্থা", "Status")}</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-mist/60">
                    <Td className="tabular-nums text-ink-2">{n(r.order)}</Td>
                    <Td className="font-medium">{t(r.name)}</Td>
                    <Td className="text-ink-2">{t(KIND[r.kind])}</Td>
                    <Td>{r.price > 0 ? `${tk(r.price)}, ${t(PERIOD[r.period])}` : t("বিনামূল্যে", "Free")}</Td>
                    <Td>
                      <Badge tone={r.visible ? "leaf" : "neutral"}>{r.visible ? t("দেখাচ্ছে", "Shown") : t("লুকানো", "Hidden")}</Badge>
                    </Td>
                    <Td>
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" icon="edit" disabled={busyId === r.id} onClick={() => setEditing(r)}>
                          {t("বদলান", "Edit")}
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={busyId === r.id}
                          onClick={() => {
                            if (!window.confirm(t(`"${r.name.bn}" মুছে ফেলবেন?`, `Delete "${r.name.en}"?`))) return;
                            void run(r.id, async () => {
                              await deletePackage(r.id);
                              res.setData((list) => list?.filter((x) => x.id !== r.id));
                              setEditing((e) => (e !== "new" && e?.id === r.id ? null : e));
                            });
                          }}
                        >
                          {t("মুছুন", "Delete")}
                        </Button>
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>
      ) : null}
    </div>
  );
}

const lines = (s: string) =>
  s
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

function PackageForm({
  initial,
  nextOrder,
  onClose,
  onSaved,
}: {
  initial: PackageRow | null;
  nextOrder: number;
  onClose: () => void;
  onSaved: (row: PackageRow) => void;
}) {
  const { t, n } = useT();
  const errorText = useErrorText();
  const [nameBn, setNameBn] = useState(initial?.name.bn ?? "");
  const [nameEn, setNameEn] = useState(initial?.name.en ?? "");
  const [descBn, setDescBn] = useState(initial?.description.bn ?? "");
  const [descEn, setDescEn] = useState(initial?.description.en ?? "");
  const [featBn, setFeatBn] = useState(initial?.features.map((f) => f.bn).join("\n") ?? "");
  const [featEn, setFeatEn] = useState(initial?.features.map((f) => f.en).join("\n") ?? "");
  const [kind, setKind] = useState<PackageKind>(initial?.kind ?? "prescription");
  const [price, setPrice] = useState(String(initial?.price ?? ""));
  const [period, setPeriod] = useState<PackagePeriod>(initial?.period ?? "month");
  const [order, setOrder] = useState(String(initial?.order ?? nextOrder));
  const [highlighted, setHighlighted] = useState(initial?.highlighted ?? false);
  const [visible, setVisible] = useState(initial?.visible ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const bn = lines(featBn);
    const en = lines(featEn);
    const ord = Number(order);
    const own = kind === "soon" ? Number(price) : 0;
    if (![nameBn, nameEn, descBn, descEn].every((s) => s.trim())) return setError(t("নাম ও বিবরণ দুই ভাষাতেই দিন।", "Enter the name and description in both languages."));
    if (bn.length !== en.length) return setError(t("সুবিধার লাইন দুই ভাষায় সমান হতে হবে।", "The features need the same number of lines in both languages."));
    if (bn.length > PACKAGE_MAX_FEATURES) return setError(t(`সুবিধা সর্বোচ্চ ${n(PACKAGE_MAX_FEATURES)}টি।`, `At most ${PACKAGE_MAX_FEATURES} features.`));
    if (kind === "soon" && !(price.trim() && own >= 0 && own <= 10_000)) return setError(t("সঠিক দাম দিন।", "Enter a valid price."));
    if (!order.trim() || !Number.isInteger(ord) || ord < 0 || ord > 999) return setError(t("ক্রম ০ থেকে ৯৯৯-এর মধ্যে দিন।", "Order must be between 0 and 999."));
    const body: PackageInput = {
      name: { bn: nameBn.trim(), en: nameEn.trim() },
      description: { bn: descBn.trim(), en: descEn.trim() },
      features: bn.map((b, i) => ({ bn: b, en: en[i] })),
      kind,
      price: own,
      period,
      highlighted,
      visible,
      order: ord,
    };
    setError("");
    setBusy(true);
    try {
      onSaved(initial ? await updatePackage(initial.id, body) : await addPackage(body));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Card title={initial ? t("প্যাকেজ বদলান", "Edit package") : t("নতুন প্যাকেজ", "New package")} className="mb-6">
      <form onSubmit={submit} className="space-y-4 px-5 pb-5 pt-3">
        <div className="grid gap-4 md:grid-cols-2">
          <Field htmlFor="pk-name-bn" label={t("নাম (বাংলা)", "Name (Bangla)")}>
            <TextInput id="pk-name-bn" maxLength={60} value={nameBn} onChange={(e) => setNameBn(e.target.value)} />
          </Field>
          <Field htmlFor="pk-name-en" label={t("নাম (ইংরেজি)", "Name (English)")}>
            <TextInput id="pk-name-en" maxLength={60} value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
          </Field>
          <Field htmlFor="pk-desc-bn" label={t("বিবরণ (বাংলা)", "Description (Bangla)")}>
            <TextArea id="pk-desc-bn" rows={2} maxLength={240} value={descBn} onChange={(e) => setDescBn(e.target.value)} />
          </Field>
          <Field htmlFor="pk-desc-en" label={t("বিবরণ (ইংরেজি)", "Description (English)")}>
            <TextArea id="pk-desc-en" rows={2} maxLength={240} value={descEn} onChange={(e) => setDescEn(e.target.value)} />
          </Field>
          <Field htmlFor="pk-feat-bn" label={t("সুবিধা (বাংলা)", "Features (Bangla)")} hint={t("প্রতি লাইনে একটি", "One per line")}>
            <TextArea id="pk-feat-bn" rows={4} value={featBn} onChange={(e) => setFeatBn(e.target.value)} />
          </Field>
          <Field htmlFor="pk-feat-en" label={t("সুবিধা (ইংরেজি)", "Features (English)")} hint={t("একই ক্রমে, প্রতি লাইনে একটি", "Same order, one per line")}>
            <TextArea id="pk-feat-en" rows={4} value={featEn} onChange={(e) => setFeatEn(e.target.value)} />
          </Field>
          <Field htmlFor="pk-kind" label={t("ধরন", "Type")}>
            <Select id="pk-kind" value={kind} onChange={(e) => setKind(e.target.value as PackageKind)}>
              {PACKAGE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {t(KIND[k])}
                </option>
              ))}
            </Select>
          </Field>
          <Field htmlFor="pk-order" label={t("ক্রম", "Order")} hint={t("ছোট সংখ্যা আগে দেখায়", "Lower numbers come first")}>
            <TextInput id="pk-order" inputMode="numeric" value={order} onChange={(e) => setOrder(e.target.value)} />
          </Field>
          {kind === "soon" ? (
            <>
              <Field htmlFor="pk-price" label={t("দাম (টাকা)", "Price (taka)")}>
                <TextInput id="pk-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} />
              </Field>
              <Field htmlFor="pk-period" label={t("মেয়াদ", "Period")}>
                <Select id="pk-period" value={period} onChange={(e) => setPeriod(e.target.value as PackagePeriod)}>
                  {PACKAGE_PERIODS.map((p) => (
                    <option key={p} value={p}>
                      {t(PERIOD[p])}
                    </option>
                  ))}
                </Select>
              </Field>
            </>
          ) : null}
        </div>
        <Checkbox id="pk-high" checked={highlighted} onChange={setHighlighted}>
          {t("আলাদা করে দেখান", "Highlight this package")}
        </Checkbox>
        <Checkbox id="pk-vis" checked={visible} onChange={setVisible}>
          {t("কৃষকদের দেখান", "Show to farmers")}
        </Checkbox>
        {error ? <Notice tone="alarm">{error}</Notice> : null}
        <div className="flex gap-2">
          <Button type="submit" loading={busy}>
            {t("সংরক্ষণ", "Save")}
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t("বাতিল", "Cancel")}
          </Button>
        </div>
      </form>
    </Card>
  );
}
