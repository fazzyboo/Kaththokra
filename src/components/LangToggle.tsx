"use client";

import { cn } from "@/lib/cn";
import { useLang } from "@/lib/i18n";

/** বাং / EN switch. Its own small file so light pages (landing, sign-in) don't pull in the app shell. */
export function LangToggle({ className }: { className?: string }) {
  const { lang, setLang } = useLang();
  return (
    <div role="radiogroup" aria-label="Language / ভাষা" className={cn("inline-flex h-9 items-center rounded-full border border-line p-0.5 text-sm", className)}>
      {(["bn", "en"] as const).map((l) => (
        <button
          key={l}
          role="radio"
          aria-checked={lang === l}
          onClick={() => setLang(l)}
          className={cn("h-8 rounded-full px-3 font-medium transition-colors", lang === l ? "bg-ink text-white" : "text-ink-2 hover:text-ink")}
        >
          {l === "bn" ? "বাং" : "EN"}
        </button>
      ))}
    </div>
  );
}
