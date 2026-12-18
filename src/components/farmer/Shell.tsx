"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/Brand";
import { DemoPanel } from "@/components/DemoPanel";
import { LangToggle } from "@/components/LangToggle";
import { ShellMain, SideNav } from "@/components/SideNav";
import type { NavItem } from "@/components/SideNav";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/cn";
import { HELPLINE } from "@/lib/data";
import { useT } from "@/lib/i18n";
import { APP_HOME, signinHref } from "@/lib/nav";
import { firstName } from "@/lib/profile";
import { useSession } from "@/lib/session";

// Kept here too: many pages import LangToggle from the farmer shell.
export { LangToggle };

export function TopBar() {
  const { t } = useT();
  return (
    <header className="no-print sticky top-0 z-30 border-b border-line/70 bg-paper/95 backdrop-blur lg:hidden">
      <div className="mx-auto flex h-16 max-w-xl items-center justify-between px-4">
        <Wordmark href={APP_HOME} />
        <div className="flex items-center gap-1.5">
          <DemoPanel />
          <Link
            href="/call"
            className="flex h-9 w-9 items-center justify-center rounded-full text-ink-2 hover:bg-mist"
            aria-label={t("কল করুন: ভয়েস এজেন্ট বা কৃষি কল সেন্টার", "Call: voice agent or Krishi Call Centre")}
          >
            <Icon name="phone" size={20} />
          </Link>
          <LangToggle />
          <AccountLink />
        </div>
      </div>
    </header>
  );
}

/** Signed in: first name (or a person icon) → Settings. Signed out: "Sign in" → back here after. */
function AccountLink() {
  const { t } = useT();
  const pathname = usePathname() ?? APP_HOME;
  const { ready, msisdnMasked, fullName } = useSession();
  if (!ready) return <span className="h-9 w-9" aria-hidden="true" />;
  if (msisdnMasked) {
    const first = firstName(fullName);
    return (
      <Link
        href="/settings"
        aria-label={t("আমার অ্যাকাউন্ট", "My account")}
        className={cn(
          "flex h-9 items-center justify-center gap-1 rounded-full text-ink-2 hover:bg-mist",
          first ? "max-w-[7.5rem] bg-mist/70 px-3 text-sm font-medium text-ink" : "w-9",
        )}
      >
        {first ? <span className="truncate">{first}</span> : <Icon name="user" size={20} />}
      </Link>
    );
  }
  return (
    <Link
      href={signinHref(pathname)}
      className="flex h-9 items-center whitespace-nowrap rounded-full bg-ink px-3 text-sm font-medium text-white hover:bg-leaf-900"
    >
      {t("সাইন ইন", "Sign in")}
    </Link>
  );
}

const NAV: NavItem[] = [
  { href: APP_HOME, icon: "home", bn: "হোম", en: "Home", match: (p) => p === APP_HOME },
  { href: "/diagnose", icon: "camera", bn: "নির্ণয়", en: "Diagnose", match: (p) => p.startsWith("/diagnose") || p.startsWith("/pay") },
  { href: "/prescriptions", icon: "file", bn: "প্রেসক্রিপশন", en: "Prescriptions", match: (p) => p.startsWith("/prescriptions") },
  { href: "/alerts", icon: "bell", bn: "সতর্কতা", en: "Alerts", match: (p) => p.startsWith("/alerts") },
  { href: "/help", icon: "help", bn: "সাহায্য", en: "Help", match: (p) => p.startsWith("/help") },
];

/** On phones the chat opens from the round button (ChatButton) and from Home: the tab bar is full. */
const CHAT: NavItem = { href: "/chat", icon: "sms", bn: "এআই সহকারী", en: "AI assistant", match: (p) => p.startsWith("/chat") };
const SIDE_NAV = [...NAV.slice(0, 2), CHAT, ...NAV.slice(2)];

/** Sidebar only: on phones these are reached from Home and Settings. */
const MORE: NavItem[] = [
  { href: "/packages", icon: "wallet", bn: "প্যাকেজ", en: "Packages", match: (p) => p.startsWith("/packages") },
  { href: "/diseases", icon: "book", bn: "রোগ পরিচিতি", en: "Disease guide", match: (p) => p.startsWith("/diseases") },
  { href: "/settings", icon: "settings", bn: "সেটিংস", en: "Settings", match: (p) => p.startsWith("/settings") },
];

/** Large screens: the sidebar replaces both the top bar and the bottom tabs. */
export function FarmerSideNav() {
  const { t, d } = useT();
  return (
    <SideNav
      brandHref={APP_HOME}
      label={t("প্রধান মেনু", "Main menu")}
      items={SIDE_NAV}
      moreItems={MORE}
      footer={
        <>
          <Link href="/call" className="flex items-center gap-3 rounded-xl bg-mist px-3 py-2.5 hover:bg-leaf-50">
            <Icon name="phone" size={20} className="shrink-0 text-leaf-700" />
            <span className="min-w-0 leading-tight">
              <span className="block font-semibold text-ink">{t("কল করুন", "Call for help")}</span>
              <span className="block text-xs text-ink-3">{t(`ভয়েস এজেন্ট বা ${d(HELPLINE)}`, `Voice agent or ${HELPLINE}`)}</span>
            </span>
          </Link>
          <div className="flex items-center justify-between gap-2">
            <LangToggle />
            <AccountLink />
          </div>
        </>
      }
    />
  );
}

/** Pages laid out in several columns on large screens. Everything else keeps one column. */
const WIDE = /^\/(?:home|help|ussd|packages|diseases(?:\/[^/]+)?|prescriptions(?:\/[^/]+)?|diagnose\/[^/]+)$/;

export function FarmerMain({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? APP_HOME;
  return <ShellMain wide={WIDE.test(pathname)}>{children}</ShellMain>;
}

/** Phones and tablets: round chat button above the tabs. Hidden where it would cover a main action. */
export function ChatButton() {
  const pathname = usePathname() ?? APP_HOME;
  const { t } = useT();
  if (/^\/(?:chat|call|diagnose|pay)/.test(pathname)) return null;
  return (
    <Link
      href="/chat"
      aria-label={t("এআই সহকারীকে জিজ্ঞাসা করুন", "Ask the AI assistant")}
      className="no-print fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] right-4 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-leaf-600 text-white shadow-lg hover:bg-leaf-700 sm:right-[max(1rem,calc(50%-17rem))] lg:hidden"
    >
      <Icon name="sms" size={25} />
    </Link>
  );
}

export function BottomNav() {
  const pathname = usePathname() ?? APP_HOME;
  const { t } = useT();
  return (
    <nav
      aria-label={t("প্রধান মেনু", "Main menu")}
      className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      <ul className="mx-auto grid h-16 max-w-xl grid-cols-5">
        {NAV.map((n) => {
          const active = n.match(pathname);
          return (
            <li key={n.href}>
              <Link
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cn("flex h-full flex-col items-center justify-center gap-0.5 text-[0.72rem]", active ? "text-leaf-700" : "text-ink-3 hover:text-ink")}
              >
                <span className={cn("flex h-7 w-12 items-center justify-center rounded-full", active && "bg-leaf-50")}>
                  <Icon name={n.icon} size={21} strokeWidth={active ? 2.1 : 1.8} />
                </span>
                <span className={cn(active && "font-semibold")}>{t(n.bn, n.en)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function PageHeader({ title, subtitle, back, action }: { title?: ReactNode; subtitle?: ReactNode; back?: string | true; action?: ReactNode }) {
  const router = useRouter();
  const { t } = useT();
  return (
    <div className="mb-6 pt-5">
      {back ? (
        typeof back === "string" ? (
          <Link href={back} className="-ml-2 mb-3 inline-flex h-9 items-center gap-1 rounded-lg pl-1 pr-3 text-[0.95rem] text-ink-2 hover:bg-mist">
            <Icon name="chevronLeft" size={20} />
            {t("ফিরে যান", "Back")}
          </Link>
        ) : (
          <button onClick={() => router.back()} className="-ml-2 mb-3 inline-flex h-9 items-center gap-1 rounded-lg pl-1 pr-3 text-[0.95rem] text-ink-2 hover:bg-mist">
            <Icon name="chevronLeft" size={20} />
            {t("ফিরে যান", "Back")}
          </button>
        )
      ) : null}
      {title || subtitle || action ? (
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title ? <h1 className="font-display text-[1.75rem] leading-tight text-ink">{title}</h1> : null}
            {subtitle ? <p className="mt-1.5 text-[0.98rem] leading-relaxed text-ink-2">{subtitle}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
    </div>
  );
}

/** The officer-consult disclaimer that every result carries (SRS WEB-5, BR R-8). */
export function Disclaimer() {
  const { t } = useT();
  return (
    <p className="flex gap-2.5 rounded-2xl border border-line px-4 py-3 text-sm leading-relaxed text-ink-2">
      <Icon name="shield" size={18} className="mt-0.5 shrink-0 text-ink-3" />
      {t(
        "এটি পরামর্শ, নিশ্চয়তা নয়। আপনার এলাকার উপসহকারী কৃষি কর্মকর্তার সাথে কথা বলুন।",
        "This is advice, not a guarantee. Consult your local agriculture officer.",
      )}
    </p>
  );
}
