"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/Brand";
import { DemoPanel } from "@/components/DemoPanel";
import { Icon } from "@/components/ui/Icon";
import type { IconName } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";

export type NavItem = { href: string; icon: IconName; bn: string; en: string; match: (p: string) => boolean };

/*
  Left sidebar of the farmer and dealer apps on large screens (lg, 1024px and up).
  Below lg it is hidden and the shells show their top bar and bottom tabs instead.
*/
export function SideNav({
  brandHref,
  sub,
  label,
  items,
  moreItems,
  footer,
}: {
  brandHref: string;
  sub?: string;
  label: string;
  items: NavItem[];
  moreItems?: NavItem[];
  footer: ReactNode;
}) {
  return (
    <aside className="no-print sticky top-0 z-30 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-paper lg:flex">
      <div className="flex items-center justify-between gap-2 px-5 pb-5 pt-6">
        <Wordmark href={brandHref} sub={sub} />
        <DemoPanel align="left" />
      </div>
      <nav aria-label={label} className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
        <NavList items={items} />
        {moreItems?.length ? (
          <div className="mt-4 border-t border-line pt-4">
            <NavList items={moreItems} />
          </div>
        ) : null}
      </nav>
      <div className="space-y-3 border-t border-line px-4 py-4">{footer}</div>
    </aside>
  );
}

function NavList({ items }: { items: NavItem[] }) {
  const pathname = usePathname() ?? "";
  const { t } = useT();
  return (
    <ul className="space-y-1">
      {items.map((n) => {
        const active = n.match(pathname);
        return (
          <li key={n.href}>
            <Link
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-11 items-center gap-3 rounded-xl px-3 text-[0.98rem] transition-colors",
                active ? "bg-leaf-50 font-semibold text-leaf-800" : "text-ink-2 hover:bg-mist hover:text-ink",
              )}
            >
              <Icon name={n.icon} size={21} strokeWidth={active ? 2.1 : 1.8} />
              {t(n.bn, n.en)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Page column. Phones and tablets: one narrow column above the bottom tabs. Large screens:
 * `wide` pages get room for several columns, the rest (forms, steps, reading) stay readable.
 */
export function ShellMain({ wide, children }: { wide: boolean; children: ReactNode }) {
  return (
    <main className={cn("mx-auto max-w-xl px-4 pb-32 lg:px-8 lg:pb-16 lg:pt-5", wide ? "lg:max-w-6xl" : "lg:max-w-2xl")}>{children}</main>
  );
}
