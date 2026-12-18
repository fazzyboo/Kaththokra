"use client";

import Link from "next/link";
import { LoadFailed, Loading, useLoad } from "@/components/admin/Load";
import { AdminHeader, Card, Table, Td, Th, statusTone } from "@/components/admin/Shell";
import { CropGlyph } from "@/components/CropGlyph";
import { Badge } from "@/components/ui/Display";
import { Icon } from "@/components/ui/Icon";
import { KB_LABEL, KB_STATUS_ORDER } from "@/lib/admin-types";
import { getKbList } from "@/lib/api";
import { cn } from "@/lib/cn";
import { CROPS } from "@/lib/data";
import { useT } from "@/lib/i18n";

/** Knowledge base: draft → review → approved → published (SRS ADM-3, BR R-7). */
export default function KbListPage() {
  const { t, n } = useT();
  const res = useLoad(() => getKbList(), []);
  const DISEASES = res.data ?? [];
  const counts = KB_STATUS_ORDER.slice(0, 4).map((s) => ({ s, c: DISEASES.filter((d) => d.kbStatus === s).length }));

  return (
    <div>
      <AdminHeader
        title={t("জ্ঞানভান্ডার", "Knowledge base")}
        description={t(
          "শুরুর চিকিৎসাগুলো ডেমো তথ্য, কোনো কৃষিবিদ অনুমোদন করেননি। নতুন সংস্করণ প্রকাশের আগে কৃষিবিদের অনুমোদন লাগে।",
          "The starting treatments are demo data that no agronomist has approved. A new version needs an agronomist's approval before it is published.",
        )}
      />

      <ol className="mb-6 grid grid-cols-2 gap-2 md:grid-cols-4">
        {counts.map(({ s, c }, i) => (
          <li key={s} className="flex items-center gap-2">
            <div className={cn("flex-1 rounded-2xl border px-4 py-3", s === "published" ? "border-leaf-200 bg-leaf-50/60" : "border-line bg-paper")}>
              <p className="text-sm text-ink-3">{t(KB_LABEL[s])}</p>
              <p className="text-xl font-semibold">{n(c)}</p>
            </div>
            {i < counts.length - 1 ? <Icon name="chevronRight" size={16} className="hidden shrink-0 text-ink-3 md:block" /> : null}
          </li>
        ))}
      </ol>

      {res.error ? <LoadFailed error={res.error} onRetry={() => void res.reload()} /> : null}
      {res.loading ? <Loading rows={4} /> : null}

      {res.data && CROPS.map((c) => (
        <Card key={c.id} className="mb-5">
          <div className="flex items-center gap-2 px-5 pt-4">
            <CropGlyph crop={c.id} size={24} />
            <h2 className="font-semibold">{t(c.name)}</h2>
          </div>
          <Table className="mt-2">
            <thead>
              <tr>
                <Th>{t("রোগ", "Disease")}</Th>
                <Th>{t("কোড", "Code")}</Th>
                <Th>{t("সক্রিয় উপাদান", "Active ingredient")}</Th>
                <Th>{t("সংস্করণ", "Version")}</Th>
                <Th>{t("অবস্থা", "Status")}</Th>
                <Th>{t("অনুমোদন", "Approved by")}</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {DISEASES.filter((d) => d.crop === c.id).map((d) => (
                <tr key={d.code} className="hover:bg-mist/60">
                  <Td className="font-medium">
                    <Link href={`/admin/kb/${d.code}`} className="hover:underline">
                      {t(d.name)}
                    </Link>
                  </Td>
                  <Td className="font-mono text-xs text-ink-2">{d.code}</Td>
                  <Td className="text-ink-2">{d.healthy ? "—" : t(d.activeIngredient)}</Td>
                  <Td className="tabular-nums">
                    v{d.kbVersion}
                    {d.hasDraft && d.kbVersion !== d.publishedVersion ? (
                      <span className="block text-xs text-ink-3">{t(`প্রকাশিত v${d.publishedVersion}`, `live v${d.publishedVersion}`)}</span>
                    ) : null}
                  </Td>
                  <Td>
                    <Badge tone={statusTone(d.kbStatus)}>{t(KB_LABEL[d.kbStatus])}</Badge>
                  </Td>
                  <Td className="text-ink-2">{d.approvedBy ?? <Badge tone="sun">{t("ডেমো তথ্য", "Demo data")}</Badge>}</Td>
                  <Td className="text-right">
                    <Link href={`/admin/kb/${d.code}`} className="text-sm text-leaf-700">
                      {t("খুলুন", "Open")}
                    </Link>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      ))}
    </div>
  );
}
