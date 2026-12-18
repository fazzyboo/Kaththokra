import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/Brand";
import { LangToggle } from "@/components/LangToggle";
import { LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { getLandingConfig } from "./config";
import { Bi, bnDigits } from "./Bi";

const FOOTER = [
  { href: "/about", bn: "আমাদের কথা", en: "About" },
  { href: "/privacy", bn: "গোপনীয়তা", en: "Privacy" },
  { href: "/terms", bn: "শর্তাবলি", en: "Terms" },
  { href: "/help", bn: "সাহায্য", en: "Help" },
  { href: "/dealer/onboard", bn: "ডিলারদের জন্য", en: "For dealers" },
];

/** Light shell for the public landing page: no app nav, no bottom bar. */
export default async function MarketingLayout({ children }: { children: ReactNode }) {
  const { helpline } = await getLandingConfig();
  return (
    <div className="min-h-dvh bg-paper">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-4">
          <Wordmark href="/" />
          <div className="flex items-center gap-2">
            <LangToggle />
            <LinkButton href="/signin" size="sm" variant="dark">
              <Bi bn="সাইন ইন" en="Sign in" />
            </LinkButton>
          </div>
        </div>
      </header>

      {children}

      <footer className="border-t border-line bg-mist/60">
        <div className="mx-auto max-w-5xl px-4 py-8">
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[0.95rem]">
              {FOOTER.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="inline-flex min-h-10 items-center text-ink-2 underline-offset-2 hover:text-ink hover:underline">
                    <Bi bn={l.bn} en={l.en} />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <a href={`tel:${helpline}`} className="mt-4 inline-flex min-h-11 items-center gap-2 font-medium text-leaf-700">
            <Icon name="phone" size={18} />
            <Bi bn={`কৃষি কল সেন্টার ${bnDigits(helpline)}`} en={`Krishi Call Centre ${helpline}`} />
          </a>
          <p className="mt-4 text-xs text-ink-3">
            <Bi bn="© কাঠঠোকরা" en="© Kaththokra" />
          </p>
        </div>
      </footer>
    </div>
  );
}
