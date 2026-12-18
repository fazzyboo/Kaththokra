"use client";

import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { useT } from "@/lib/i18n";

export function BackToStart() {
  const { t } = useT();
  return (
    <Link href="/" className="-ml-2 mb-4 inline-flex h-10 items-center gap-1 rounded-lg pl-1 pr-3 text-[0.95rem] text-ink-2 hover:bg-mist">
      <Icon name="chevronLeft" size={20} />
      {t("শুরুর পাতা", "Back to start")}
    </Link>
  );
}
