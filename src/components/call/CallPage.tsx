"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { AuthFlow } from "@/components/auth/AuthFlow";
import { BetaBadge, BetaNote } from "@/components/BetaNote";
import { PageHeader } from "@/components/farmer/Shell";
import { Button, LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { IconName } from "@/components/ui/Icon";
import { useConfig } from "@/lib/config";
import { useLang, useT } from "@/lib/i18n";
import { useSession } from "@/lib/session";
import { VoiceCall } from "./VoiceCall";

/** Whom to call: the AI voice agent (in the browser, beta) or the government call centre (a phone call). */
export function CallPage() {
  const { t, d } = useT();
  const { lang } = useLang();
  const { helpline } = useConfig();
  const { ready, msisdnMasked, profileComplete } = useSession();
  const [calling, setCalling] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const signedIn = ready && !!msisdnMasked && profileComplete;

  // After signing in the farmer is back at the choice: the browser only lets a tap start the sound.
  if (signingIn && !signedIn)
    return (
      <div>
        <PageHeader title={t("ভয়েস এজেন্ট", "Voice agent")} subtitle={t("এআই ভয়েস এজেন্টের সাথে কথা বলতে সাইন ইন করুন।", "Sign in to talk to the AI voice agent.")} />
        <div className="lg:max-w-lg">
          <AuthFlow next="/call" compact onDone={() => setSigningIn(false)} />
          <Button variant="ghost" block className="mt-3" onClick={() => setSigningIn(false)}>
            {t("ফিরে যান", "Back")}
          </Button>
        </div>
      </div>
    );

  // A new key when the language changes: the call restarts in that language.
  if (calling) return <VoiceCall key={lang} lang={lang} onClose={() => setCalling(false)} />;

  return (
    <div>
      <PageHeader title={t("কাকে কল করবেন?", "Who do you want to call?")} subtitle={t("এআই ভয়েস এজেন্ট অথবা সরকারি কৃষি কল সেন্টার।", "The AI voice agent or the government call centre.")} />
      <div className="grid gap-4">
        <Choice
          icon="mic"
          title={t("এআই ভয়েস এজেন্ট", "AI voice agent")}
          beta
          lines={[
            t("মুখে প্রশ্ন করুন, উত্তর শুনুন", "Ask out loud and hear the answer"),
            t("যেকোনো সময়, ইন্টারনেট দিয়ে", "Any time, over the internet"),
            t("রোগ, পোকা ও ফসলের যত্ন নিয়ে", "About diseases, pests and crop care"),
          ]}
        >
          <Button size="lg" block icon="phone" disabled={!ready} onClick={() => (signedIn ? setCalling(true) : setSigningIn(true))}>
            {t("ভয়েস এজেন্টকে কল করুন", "Call the voice agent")}
          </Button>
          <p className="mt-3 text-sm leading-relaxed text-ink-3">
            {t("এখনো তৈরি হচ্ছে। ভুল শুনতে বা ভুল বলতে পারে।", "Under development. It can mishear you or be wrong.")}
          </p>
        </Choice>

        <Choice
          icon="phone"
          title={t(`কৃষি কল সেন্টার ${d(helpline)}`, `Krishi Call Centre ${helpline}`)}
          lines={[
            t("সরকারি কৃষি সেবা", "Government agriculture service"),
            t("কৃষি বিশেষজ্ঞের সাথে সরাসরি কথা", "Talk to an agriculture expert"),
            t("ফোন থেকে সাধারণ কল", "A normal call from your phone"),
          ]}
        >
          <LinkButton href={`tel:${helpline}`} size="lg" variant="secondary" block icon="phone">
            {t(`${d(helpline)} নম্বরে কল করুন`, `Call ${helpline}`)}
          </LinkButton>
        </Choice>
      </div>
      <BetaNote className="mt-5">
        {t("ভয়েস এজেন্ট পরীক্ষামূলক। জরুরি বিষয়ে কৃষি কল সেন্টারে কল করুন।", "The voice agent is experimental. For anything important, call the Krishi Call Centre.")}
      </BetaNote>
    </div>
  );
}

function Choice({ icon, title, beta, lines, children }: { icon: IconName; title: string; beta?: boolean; lines: string[]; children: ReactNode }) {
  return (
    <section className="rounded-sheet border border-line bg-paper p-5">
      <div className="flex items-center gap-3.5">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-leaf-50 text-leaf-700">
          <Icon name={icon} size={24} />
        </span>
        <h2 className="min-w-0 flex-1 text-lg font-semibold leading-snug">{title}</h2>
        {beta ? <BetaBadge /> : null}
      </div>
      <ul className="mb-5 mt-4 space-y-1.5">
        {lines.map((l) => (
          <li key={l} className="flex gap-2.5 text-[0.95rem] text-ink-2">
            <Icon name="check" size={18} className="mt-0.5 shrink-0 text-leaf-600" />
            {l}
          </li>
        ))}
      </ul>
      {children}
    </section>
  );
}
