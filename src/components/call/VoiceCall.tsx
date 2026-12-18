"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { BetaBadge } from "@/components/BetaNote";
import { Answer } from "@/components/chat/Answer";
import { Button, LinkButton } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Display";
import { Icon } from "@/components/ui/Icon";
import type { IconName } from "@/components/ui/Icon";
import { isApiError, sendChat } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useConfig } from "@/lib/config";
import { useT } from "@/lib/i18n";
import { CHAT_MAX_CHARS, CHAT_MAX_TURNS } from "@/lib/rag-types";
import type { ChatTurn } from "@/lib/rag-types";
import { canListen, loadVoices, newRecognition, pickVoice, speechParts } from "@/lib/voice";
import type { Recognition } from "@/lib/voice";

/*
  A call with the AI voice agent, in the browser: listen (speech recognition), ask /api/chat
  (the same assistant, sources and limits as the chat, with short answers), speak, listen again.
  Nothing is recorded or stored by us; the text stays on screen until the call is closed.
*/

type Phase = "speaking" | "listening" | "thinking" | "waiting" | "ended";

const PHASE_ICON: Record<Phase, IconName> = { speaking: "volume", listening: "mic", thinking: "search", waiting: "mic", ended: "phone" };

export function VoiceCall({ lang, onClose }: { lang: "bn" | "en"; onClose: () => void }) {
  const { t, d } = useT();
  const { helpline } = useConfig();
  const speechLang = lang === "bn" ? "bn-BD" : "en-US";
  const [phase, setPhase] = useState<Phase>("speaking");
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [heard, setHeard] = useState("");
  const [error, setError] = useState("");
  const [silent, setSilent] = useState(false);
  const [seconds, setSeconds] = useState(0);

  const turnsRef = useRef<ChatTurn[]>([]);
  const recRef = useRef<Recognition | null>(null);
  /** Goes up at every step and interruption, so late speech and network results are ignored. */
  const step = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

  const stopAudio = useCallback(() => {
    step.current++;
    recRef.current?.abort();
    recRef.current = null;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  /** Speaks, then calls `then`. Without a voice for the language, the text on screen has to do. */
  const speak = async (text: string, then: () => void) => {
    const my = ++step.current;
    setPhase("speaking");
    const synth = "speechSynthesis" in window ? window.speechSynthesis : null;
    const voices = synth ? await loadVoices() : [];
    if (my !== step.current) return;
    const voice = pickVoice(voices, speechLang);
    // Some phones list no voices but still speak. A list without this language means they can't.
    if (!synth || (!voice && voices.length)) {
      setSilent(true);
      then();
      return;
    }
    synth.cancel();
    for (const part of speechParts(text)) {
      await new Promise<void>((resolve) => {
        const u = new SpeechSynthesisUtterance(part);
        u.lang = voice?.lang ?? speechLang;
        if (voice) u.voice = voice;
        u.rate = 0.95;
        // A lost "end" event must not leave the call hanging.
        const timer = window.setTimeout(resolve, 4_000 + part.length * 150);
        u.onend = u.onerror = () => {
          window.clearTimeout(timer);
          resolve();
        };
        synth.speak(u);
      });
      if (my !== step.current) return;
    }
    then();
  };

  const listen = () => {
    const my = ++step.current;
    setHeard("");
    const rec = newRecognition(speechLang);
    if (!rec) {
      setPhase("waiting");
      setError(t("এই ব্রাউজার কথা শুনতে পারে না। Chrome বা Edge ব্যবহার করুন, অথবা চ্যাটে লিখুন।", "This browser can't listen. Use Chrome or Edge, or write in the chat."));
      return;
    }
    recRef.current = rec;
    let said = "";
    let failed = "";
    rec.onresult = (e) => {
      if (my !== step.current) return;
      said = Array.from(e.results, (r) => r[0].transcript).join(" ").trim();
      setHeard(said);
    };
    rec.onerror = (e) => {
      failed = e.error;
    };
    rec.onend = () => {
      if (my !== step.current) return;
      recRef.current = null;
      if (said) {
        void ask(said.slice(0, CHAT_MAX_CHARS));
        return;
      }
      setPhase("waiting");
      if (failed === "not-allowed" || failed === "service-not-allowed")
        setError(t("মাইক্রোফোনের অনুমতি নেই। ব্রাউজারের সেটিংসে অনুমতি দিয়ে আবার চেষ্টা করুন।", "The microphone is blocked. Allow it in your browser settings, then try again."));
      else if (failed === "audio-capture") setError(t("মাইক্রোফোন পাওয়া যায়নি।", "No microphone was found."));
      else if (failed === "network") setError(t("কথা বোঝার সেবায় পৌঁছানো যায়নি। ইন্টারনেট দেখুন।", "Couldn't reach the speech service. Check your internet."));
      else if (failed === "language-not-supported") setError(t("এই ব্রাউজার বাংলা শুনতে পারে না। Chrome ব্যবহার করুন।", "This browser can't listen in this language. Use Chrome."));
    };
    setError("");
    setPhase("listening");
    try {
      rec.start();
    } catch {
      setPhase("waiting");
    }
  };

  const ask = async (question: string) => {
    const my = ++step.current;
    setPhase("thinking");
    const before = turnsRef.current;
    const next: ChatTurn[] = [...before, { role: "user", text: question }];
    turnsRef.current = next;
    setTurns(next);
    setHeard("");
    const sent = next.slice(-CHAT_MAX_TURNS);
    if (sent[0].role === "assistant") sent.shift();
    try {
      const { answer } = await sendChat(sent, { voice: true });
      if (my !== step.current) return;
      turnsRef.current = [...next, { role: "assistant", text: answer }];
      setTurns(turnsRef.current);
      void speak(answer, listen);
    } catch (e) {
      if (my !== step.current) return;
      // Dropped from the history: an unanswered question would confuse the next answer.
      turnsRef.current = before;
      setTurns(before);
      setPhase("waiting");
      setError(
        isApiError(e) && e.code === "RATE_LIMITED"
          ? t("অনেক প্রশ্ন করে ফেলেছেন। একটু পরে আবার চেষ্টা করুন।", "That's a lot of questions. Please try again later.")
          : isApiError(e) && e.code === "GEMINI_BUSY"
            ? t("এজেন্ট এখন ব্যস্ত। এক মিনিট পরে আবার চেষ্টা করুন।", "The agent is busy. Try again in a minute.")
            : isApiError(e) && e.status === 401
              ? t("আবার সাইন ইন করে কল করুন।", "Please sign in again, then call.")
              : t("উত্তর আনা যায়নি। আবার বলুন।", "Couldn't get an answer. Please say it again."),
      );
    }
  };

  // Starts the call. The cleanup also covers leaving the page during a call.
  useEffect(() => {
    if (canListen())
      void speak(
        t(
          "আসসালামু আলাইকুম। আমি কাঠঠোকরার এআই ভয়েস এজেন্ট। আপনার ফসলের কী সমস্যা, বলুন।",
          "Hello. I am the Kaththokra AI voice agent. Tell me what is wrong with your crop.",
        ),
        listen,
      );
    else listen();
    return stopAudio;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const live = phase !== "ended";
  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [live]);

  useEffect(() => {
    if (turns.length) endRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [turns]);

  const hangUp = () => {
    stopAudio();
    setError("");
    setPhase("ended");
  };

  const interrupt = () => {
    stopAudio();
    listen();
  };

  const status: Record<Phase, string> = {
    speaking: t("এজেন্ট বলছে…", "The agent is speaking…"),
    listening: t("শুনছি, বলুন", "Listening, go ahead"),
    thinking: t("উত্তর খুঁজছি…", "Looking for the answer…"),
    waiting: t("বলতে মাইকে চাপ দিন", "Tap the microphone to speak"),
    ended: t("কল শেষ", "Call ended"),
  };
  const pad = (v: number) => String(v).padStart(2, "0");

  return (
    <div className="pt-5 lg:mx-auto lg:max-w-xl">
      <section className="rounded-sheet bg-leaf-900 px-5 py-7 text-center text-white">
        <div className="flex items-center justify-center gap-2">
          <h1 className="text-lg font-semibold">{t("এআই ভয়েস এজেন্ট", "AI voice agent")}</h1>
          <BetaBadge />
        </div>
        <p className="mt-0.5 text-sm tabular-nums text-white/70">{d(`${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`)}</p>

        <span
          aria-hidden="true"
          className={cn(
            "mx-auto mt-7 flex h-24 w-24 items-center justify-center rounded-full",
            phase === "listening" ? "bg-leaf-500 ring-8 ring-leaf-500/30" : phase === "speaking" ? "bg-white/20 ring-8 ring-white/10" : "bg-white/10",
          )}
        >
          <Icon name={PHASE_ICON[phase]} size={40} />
        </span>
        <p className="mt-6 text-lg" role="status">
          {status[phase]}
        </p>
        <p className="mt-1 min-h-6 text-sm text-white/80 [overflow-wrap:anywhere]">{heard}</p>

        {live ? (
          <div className="mt-5 flex items-center justify-center gap-5">
            <button
              type="button"
              disabled={phase === "listening" || phase === "thinking"}
              onClick={interrupt}
              aria-label={phase === "speaking" ? t("থামিয়ে কথা বলুন", "Interrupt and speak") : t("কথা বলুন", "Speak")}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-leaf-900 hover:bg-leaf-50 disabled:opacity-40"
            >
              <Icon name="mic" size={24} />
            </button>
            <button
              type="button"
              onClick={hangUp}
              aria-label={t("কল কাটুন", "End the call")}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-alarm text-white hover:opacity-90"
            >
              <Icon name="phone" size={24} className="rotate-[135deg]" />
            </button>
          </div>
        ) : null}
      </section>

      {error ? (
        <Notice tone="alarm" className="mt-4">
          {error}
        </Notice>
      ) : null}
      {silent ? (
        <Notice tone="neutral" className="mt-4">
          {t("এই ব্রাউজারে বাংলা কণ্ঠ নেই, তাই উত্তর নিচে লেখা দেখাবে।", "This browser has no voice for this language, so answers appear as text below.")}
        </Notice>
      ) : null}

      {turns.length ? (
        <div className="mt-5 space-y-4" role="log" aria-label={t("কথোপকথন", "Conversation")}>
          {turns.map((m, i) =>
            m.role === "user" ? (
              <p key={i} className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-leaf-600 px-4 py-2.5 text-white [overflow-wrap:anywhere]">
                {m.text}
              </p>
            ) : (
              <div key={i} className="max-w-[95%]">
                <Answer text={m.text} />
              </div>
            ),
          )}
          <div ref={endRef} className="scroll-mb-24" />
        </div>
      ) : null}

      <div className="mt-6 grid gap-3">
        {live ? null : (
          <Button block onClick={onClose}>
            {t("আবার কল করুন", "Call again")}
          </Button>
        )}
        <LinkButton href={`tel:${helpline}`} variant="secondary" block icon="phone">
          {t(`কৃষি কল সেন্টার ${d(helpline)}`, `Krishi Call Centre ${helpline}`)}
        </LinkButton>
        <LinkButton href="/chat" variant="ghost" block icon="sms">
          {t("চ্যাটে লিখুন", "Write in the chat")}
        </LinkButton>
      </div>
      <p className="mt-3 text-center text-xs text-ink-3">
        {t("বেটা, এখনো তৈরি হচ্ছে। এআই ভুল করতে পারে। এটি পরামর্শ, নিশ্চয়তা নয়।", "Beta, under development. The AI can be wrong. This is advice, not a guarantee.")}
      </p>
    </div>
  );
}
