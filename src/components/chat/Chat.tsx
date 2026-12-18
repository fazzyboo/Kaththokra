"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { AuthFlow } from "@/components/auth/AuthFlow";
import { BetaBadge, BetaNote } from "@/components/BetaNote";
import { PageHeader } from "@/components/farmer/Shell";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Display";
import { Icon } from "@/components/ui/Icon";
import { isApiError, sendChat } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { CHAT_MAX_CHARS, CHAT_MAX_TURNS } from "@/lib/rag-types";
import type { ChatReply, ChatTurn } from "@/lib/rag-types";
import { useSession } from "@/lib/session";
import { Answer } from "./Answer";

type Message = { role: "user"; text: string } | { role: "assistant"; text: string; reply: Omit<ChatReply, "answer"> };

/** This tab only: the server keeps no conversations. Per account, so a shared phone doesn't mix them. */
const storeKey = (who: string) => `kk.chat.${who}`;

function readStore(who: string): Message[] {
  try {
    const v: unknown = JSON.parse(window.sessionStorage.getItem(storeKey(who)) ?? "[]");
    return Array.isArray(v) ? (v as Message[]) : [];
  } catch {
    return [];
  }
}

const SUGGESTIONS = [
  { bn: "ধানের ব্লাস্ট রোগ কীভাবে চিনব?", en: "How do I recognise rice blast?" },
  { bn: "আলুর মড়ক ঠেকাতে কী করব?", en: "How do I prevent potato late blight?" },
  { bn: "টমেটোর পাতা কুঁকড়ে যাচ্ছে কেন?", en: "Why are my tomato leaves curling?" },
];

export function Chat() {
  const { t } = useT();
  const { ready, msisdnMasked, profileComplete, refreshFarmer } = useSession();
  const prepared = useSearchParams().get("q")?.slice(0, CHAT_MAX_CHARS) ?? "";
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState(prepared);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const who = ready && msisdnMasked && profileComplete ? msisdnMasked : null;

  useEffect(() => {
    setMessages(who ? readStore(who) : []);
  }, [who]);

  useEffect(() => {
    if (messages.length || busy) endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [messages, busy]);

  if (!ready) return null;

  if (!who)
    return (
      <div>
        <PageHeader
          title={t("এআই সহকারী", "AI assistant")}
          subtitle={t("রোগ, পোকা আর ফসলের যত্ন নিয়ে প্রশ্ন করতে সাইন ইন করুন।", "Sign in to ask about diseases, pests and crop care.")}
        />
        <div className="lg:max-w-lg">
          <AuthFlow next="/chat" compact onDone={() => undefined} />
        </div>
      </div>
    );

  const save = (next: Message[]) => {
    setMessages(next);
    try {
      window.sessionStorage.setItem(storeKey(who), JSON.stringify(next.slice(-40)));
    } catch {
      /* storage full or blocked: the chat still works until the page closes */
    }
  };

  const errorText = (e: unknown) => {
    if (isApiError(e) && e.code === "RATE_LIMITED") return t("অনেক প্রশ্ন করে ফেলেছেন। একটু পরে আবার চেষ্টা করুন।", "That's a lot of questions. Please try again later.");
    if (isApiError(e) && e.code === "GEMINI_BUSY") return t("সহকারী এখন ব্যস্ত। এক মিনিট পরে আবার চেষ্টা করুন।", "The assistant is busy. Try again in a minute.");
    if (isApiError(e) && e.status === 0) return t("ইন্টারনেট সংযোগ নেই। আবার চেষ্টা করুন।", "No internet connection. Please try again.");
    return t("কিছু একটা ভুল হয়েছে। আবার চেষ্টা করুন।", "Something went wrong. Please try again.");
  };

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || busy) return;
    const before = messages;
    const asked: Message = { role: "user", text };
    const turns: ChatTurn[] = [...before, asked].map((m) => ({ role: m.role, text: m.text })).slice(-CHAT_MAX_TURNS);
    if (turns[0].role === "assistant") turns.shift();
    setError("");
    setInput("");
    setBusy(true);
    setMessages([...before, asked]);
    try {
      const { answer, ...reply } = await sendChat(turns);
      save([...before, asked, { role: "assistant", text: answer, reply }]);
    } catch (e) {
      // Give the question back instead of leaving it unanswered in the list.
      setMessages(before);
      setInput(text);
      setError(errorText(e));
      if (isApiError(e) && e.status === 401) await refreshFarmer().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(input);
  };

  return (
    // -mb: the input bar sits just above the tab bar instead of keeping the page's bottom space.
    <div className="-mb-16 flex min-h-[calc(100dvh-8rem)] flex-col lg:-mb-16 lg:min-h-[calc(100dvh-1.25rem)]">
      <PageHeader
        title={
          <span className="inline-flex flex-wrap items-center gap-2.5">
            {t("এআই সহকারী", "AI assistant")}
            <BetaBadge />
          </span>
        }
        subtitle={t("রোগ, পোকা আর ফসলের যত্ন নিয়ে প্রশ্ন করুন।", "Ask about diseases, pests and crop care.")}
        action={
          messages.length && !busy ? (
            <Button
              variant="ghost"
              size="sm"
              icon="plus"
              className="shrink-0"
              onClick={() => {
                save([]);
                setError("");
              }}
            >
              {t("নতুন চ্যাট", "New chat")}
            </Button>
          ) : null
        }
      />

      <div className="flex-1 space-y-5" role="log" aria-live="polite" aria-label={t("কথোপকথন", "Conversation")}>
        {messages.length === 0 && !busy ? (
          <div className="space-y-2.5">
            <BetaNote className="mb-5">
              {t(
                "ইন্টারনেট থেকে খোঁজার সুবিধাটি এখনো তৈরি হচ্ছে। এখন উত্তর আসে মূলত আমাদের জ্ঞানভান্ডার থেকে।",
                "Internet search is under development. For now, answers come mainly from our knowledge base.",
              )}
            </BetaNote>
            <p className="text-[0.95rem] text-ink-2">{t("যেমন জিজ্ঞাসা করতে পারেন", "For example")}</p>
            {SUGGESTIONS.map((s) => (
              <button
                key={s.en}
                type="button"
                onClick={() => void ask(t(s))}
                className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line px-4 py-3.5 text-left transition-colors hover:border-leaf-400 hover:bg-leaf-50/50"
              >
                {t(s)}
                <Icon name="chevronRight" size={18} className="shrink-0 text-ink-3" />
              </button>
            ))}
          </div>
        ) : null}

        {messages.map((m, i) =>
          m.role === "user" ? (
            <p key={i} className="ml-auto w-fit max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-leaf-600 px-4 py-2.5 text-white [overflow-wrap:anywhere]">
              {m.text}
            </p>
          ) : (
            <div key={i} className="max-w-[95%] space-y-3">
              <Answer text={m.text} />
              <Sources reply={m.reply} />
            </div>
          ),
        )}

        {busy ? (
          <p className="flex items-center gap-2 text-[0.95rem] text-ink-3" role="status">
            <span className="live-dot h-2 w-2 rounded-full bg-leaf-500" />
            {t("উত্তর খুঁজছি…", "Looking for the answer…")}
          </p>
        ) : null}
        {/* scroll-mb keeps the newest message clear of the input bar. */}
        <div ref={endRef} className="scroll-mb-52 lg:scroll-mb-36" />
      </div>

      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 mt-6 bg-paper pb-3 pt-2 lg:bottom-0 lg:pb-5">
        {error ? (
          <Notice tone="alarm" className="mb-3">
            {error}
          </Notice>
        ) : null}
        <form onSubmit={submit} className="flex items-end gap-2 rounded-2xl border border-line-2 bg-paper p-1.5 focus-within:border-leaf-500 focus-within:ring-4 focus-within:ring-leaf-100">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void ask(input);
              }
            }}
            rows={1}
            maxLength={CHAT_MAX_CHARS}
            aria-label={t("আপনার প্রশ্ন", "Your question")}
            placeholder={t("আপনার প্রশ্ন লিখুন", "Write your question")}
            className="field-sizing-content max-h-36 min-h-11 w-full resize-none bg-transparent px-3 py-2.5 text-base text-ink outline-none placeholder:text-ink-3"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label={t("পাঠান", "Send")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-leaf-600 text-white transition-colors hover:bg-leaf-700 disabled:bg-line-2 disabled:text-ink-3"
          >
            <Icon name="send" size={20} />
          </button>
        </form>
        <p className="mt-2 text-center text-xs text-ink-3">
          {t("এআই ভুল করতে পারে। এটি পরামর্শ, নিশ্চয়তা নয়।", "The AI can be wrong. This is advice, not a guarantee.")}
        </p>
      </div>
    </div>
  );
}

function Sources({ reply }: { reply: Omit<ChatReply, "answer"> }) {
  const { t } = useT();
  if (!reply.sources.length) return <p className="text-xs text-ink-3">{t("সূত্র ছাড়া: এআই-এর সাধারণ জ্ঞান থেকে", "No source: from the AI's general knowledge")}</p>;
  const chip = "inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-xs";
  return (
    <div className="space-y-2">
      <p className="text-xs text-ink-3">{t("সূত্র", "Sources")}</p>
      <ul className="flex flex-wrap gap-1.5">
        {reply.sources.map((s, i) => (
          <li key={i} className="max-w-full">
            {s.kind === "web" ? (
              <a href={s.url} target="_blank" rel="noopener noreferrer" className={cn(chip, "bg-mist text-ink-2 hover:text-ink hover:underline")}>
                <Icon name="search" size={13} className="shrink-0" />
                <span className="truncate">{s.title}</span>
              </a>
            ) : (
              <span className={cn(chip, "bg-leaf-50 text-leaf-800")} title={t("জ্ঞানভান্ডার থেকে", "From the knowledge base")}>
                <Icon name="book" size={13} className="shrink-0" />
                <span className="truncate">{s.title}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
      {/* Google requires its search suggestions next to grounded answers. Sandboxed: no scripts, links open in a new tab. */}
      {reply.searchHtml ? (
        <iframe
          title={t("Google Search পরামর্শ", "Google Search suggestions")}
          srcDoc={`<base target="_blank">${reply.searchHtml}`}
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          className="h-14 w-full border-0"
        />
      ) : null}
    </div>
  );
}
