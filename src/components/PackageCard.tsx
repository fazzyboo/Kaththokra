"use client";

import { LinkButton } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Display";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import type { PackageKind, PackagePeriod, PackageRow } from "@/lib/package-types";

const PERIOD: Record<PackagePeriod, { bn: string; en: string }> = {
  once: { bn: "প্রতি প্রেসক্রিপশন", en: "per prescription" },
  month: { bn: "প্রতি মাস", en: "per month" },
  season: { bn: "প্রতি মৌসুম", en: "per season" },
};

const ACTION: Record<Exclude<PackageKind, "soon">, { href: string; bn: string; en: string }> = {
  prescription: { href: "/diagnose", bn: "রোগ নির্ণয় শুরু করুন", en: "Start a diagnosis" },
  alerts: { href: "/alerts", bn: "সতর্কবার্তা চালু করুন", en: "Turn on alerts" },
  free: { href: "/diagnose", bn: "বিনামূল্যে শুরু করুন", en: "Start free" },
};

export function PackageCard({ pack: p }: { pack: PackageRow }) {
  const { t, tk } = useT();
  // "once" on an announced package is a one-time price, not a price per prescription.
  const period = p.kind === "soon" && p.period === "once" ? { bn: "এককালীন", en: "one time" } : PERIOD[p.period];
  return (
    <article className={cn("flex flex-col rounded-sheet border bg-paper p-5", p.highlighted ? "border-leaf-600 ring-1 ring-leaf-600" : "border-line")}>
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-xl leading-tight">{t(p.name)}</h2>
        {p.kind === "soon" ? <Badge tone="sun">{t("শীঘ্রই আসছে", "Coming soon")}</Badge> : p.highlighted ? <Badge tone="leaf">{t("সেরা পছন্দ", "Recommended")}</Badge> : null}
      </div>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-2">
        <span className="text-3xl font-semibold">{p.price > 0 ? tk(p.price) : t("বিনামূল্যে", "Free")}</span>
        {p.price > 0 ? <span className="text-sm text-ink-3">{t(period)}</span> : null}
      </p>
      <p className="mt-2 text-[0.95rem] leading-relaxed text-ink-2">{t(p.description)}</p>
      {p.features.length ? (
        <ul className="mt-4 space-y-2">
          {p.features.map((f, i) => (
            <li key={i} className="flex gap-2.5 text-[0.95rem]">
              <Icon name="check" size={18} className="mt-0.5 shrink-0 text-leaf-600" />
              {t(f)}
            </li>
          ))}
        </ul>
      ) : null}
      {p.kind === "soon" ? null : (
        <div className="mt-auto pt-5">
          <LinkButton href={ACTION[p.kind].href} variant={p.highlighted ? "primary" : "secondary"} block>
            {t(ACTION[p.kind].bn, ACTION[p.kind].en)}
          </LinkButton>
        </div>
      )}
    </article>
  );
}
