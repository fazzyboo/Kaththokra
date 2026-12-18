"use client";

import type { ReactNode } from "react";
import { Badge } from "@/components/ui/Display";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

export function BetaBadge({ className }: { className?: string }) {
  const { t } = useT();
  return (
    <Badge tone="sun" className={className}>
      {t("বেটা", "Beta")}
    </Badge>
  );
}

/** A short note on a page whose feature works but is still being built. */
export function BetaNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start gap-2.5 rounded-2xl bg-sun-50 px-4 py-3 text-sm leading-relaxed text-[#7a3d06]", className)}>
      <BetaBadge className="bg-white/70" />
      <p className="pt-px">{children}</p>
    </div>
  );
}
