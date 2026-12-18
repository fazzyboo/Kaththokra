"use client";

import { useState } from "react";
import { RetryButton } from "@/components/diagnosis/DiagnosisResult";
import { PageHeader } from "@/components/farmer/Shell";
import { Notice } from "@/components/ui/Display";
import { isApiError, simulateUssd } from "@/lib/api";
import type { UssdLogRow } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useConfig } from "@/lib/config";
import { useT } from "@/lib/i18n";

/*
  Feature-phone USSD simulator (SRS §4). Every screen is plain-ASCII Banglish, ≤ 160 chars.
  Each Send runs the real USSD state machine on the server (POST /api/ussd/simulate, mock
  Applink only); the side log shows the Applink calls that step made.
*/

const LOG_MAX = 20;

const newSessionId = () =>
  `sim-${typeof crypto.randomUUID === "function" ? crypto.randomUUID() : Math.random().toString(36).slice(2)}`;

const logLine = (r: UssdLogRow) =>
  `${r.direction === "in" ? "←" : "→"} ${r.api} ${r.path}${r.statusCode ? ` · ${r.statusCode}` : ""}${r.ms !== undefined ? ` · ${r.ms} ms` : ""}`;

export default function UssdPage() {
  const { t } = useT();
  const { ussdCode } = useConfig();
  /** null = no call in progress */
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [text, setText] = useState("");
  /** the last screen ended the session (FIN) */
  const [ended, setEnded] = useState(false);
  const [input, setInput] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  /** failed step, kept so Retry can resend it */
  const [failed, setFailed] = useState<{ sid: string; input: string; message: string; canRetry: boolean } | null>(null);
  const idle = !sessionId;
  const live = !!sessionId && !ended;

  const step = async (sid: string, v: string) => {
    setBusy(true);
    setFailed(null);
    try {
      const r = await simulateUssd(sid, v);
      setText(r.text);
      setLog((l) => [...r.log.map(logLine).reverse(), ...l].slice(0, LOG_MAX));
      if (r.end) {
        setEnded(true);
        setSessionId(null);
      }
    } catch (e) {
      const notMock = isApiError(e) && e.status === 404;
      setFailed({
        sid,
        input: v,
        canRetry: !notMock,
        message: notMock
          ? t("সিমুলেটর শুধু ডেমো (mock) মোডে চলে।", "The simulator only runs in demo (mock) mode.")
          : t("উত্তর আসেনি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "No reply. Check your internet and try again."),
      });
    } finally {
      setBusy(false);
    }
  };

  const send = () => {
    if (busy) return;
    const v = input.trim();
    setInput("");
    if (!sessionId) {
      if (v !== ussdCode && v !== "*") return;
      const sid = newSessionId();
      setSessionId(sid);
      setEnded(false);
      setText("");
      void step(sid, "");
      return;
    }
    void step(sessionId, v);
  };

  const press = (k: string) => setInput((i) => (i + k).slice(0, 12));
  const end = () => {
    setSessionId(null);
    setEnded(false);
    setText("");
    setInput("");
    setFailed(null);
    if (live) setLog((l) => [t("সেশন বন্ধ (বাকি পেমেন্ট ৫ মিনিট রাখা থাকে)", "session closed (pending payment kept 5 min)"), ...l].slice(0, LOG_MAX));
  };

  const screen = idle && !ended ? t("কোড ডায়াল করুন:\n", "Dial the code:\n") + ussdCode : busy && !text ? "…" : text;

  return (
    <div>
      <PageHeader
        back="/help"
        title={t("বাটন ফোনে কাঠঠোকরা", "Kaththokra on a button phone")}
        subtitle={t(`ইন্টারনেট ছাড়া ${ussdCode} ডায়াল করে লক্ষণ বেছে রোগ জানুন। নিচে চেষ্টা করে দেখুন।`, `Dial ${ussdCode} without internet and pick the symptoms. Try it below.`)}
      />

      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-10">
      <div>
      <div className="mx-auto w-[17.5rem] rounded-[2.6rem] bg-[#1d2420] px-5 pb-7 pt-8 shadow-[0_30px_60px_-30px_rgba(0,0,0,0.6)]">
        <div className="rounded-xl bg-[#c9d4b4] p-3 font-mono text-[0.78rem] leading-[1.35] text-[#1f2a17] shadow-inner" aria-live="polite">
          <div className="flex justify-between text-[0.65rem] opacity-70">
            <span>Banglalink</span>
            <span>{live ? "USSD" : "12:41"}</span>
          </div>
          <div className="mt-1.5 h-[9.5rem] overflow-hidden whitespace-pre-wrap">{screen}</div>
          <div className="mt-1 flex items-center justify-between border-t border-[#1f2a17]/25 pt-1">
            <span className="min-h-[1.1rem] tracking-widest">{input || (live ? "_" : "")}</span>
            {busy ? <span className="text-[0.6rem] opacity-60">…</span> : text ? <span className="text-[0.6rem] opacity-60">{text.length}/160</span> : null}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2">
          <button onClick={send} disabled={busy} className="h-9 rounded-full bg-[#2f7d4f] text-xs font-semibold text-white disabled:opacity-60" aria-label="Send">
            {idle ? "Call" : "Send"}
          </button>
          <button onClick={() => setInput((i) => i.slice(0, -1))} className="h-9 rounded-full bg-[#3a443d] text-xs text-white/80" aria-label="Clear">
            C
          </button>
          <button onClick={end} className="h-9 rounded-full bg-[#b3332c] text-xs font-semibold text-white" aria-label="End">
            End
          </button>
          {["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"].map((k) => (
            <button key={k} onClick={() => press(k)} className="h-11 rounded-xl bg-[#2b332e] text-lg font-medium text-white active:bg-[#3a443d]">
              {k}
            </button>
          ))}
        </div>
        {idle ? (
          <button onClick={() => setInput(ussdCode)} className="mt-3 w-full text-center text-xs text-white/60 underline">
            {t(`${ussdCode} বসান`, `Type ${ussdCode}`)}
          </button>
        ) : null}
      </div>

      {failed ? (
        <div className="mx-auto mt-5 max-w-sm space-y-3">
          <Notice tone="alarm">{failed.message}</Notice>
          {failed.canRetry ? <RetryButton onClick={() => void step(failed.sid, failed.input)} /> : null}
        </div>
      ) : null}

      </div>

      <section className="mt-8 lg:mt-0">
        <h2 className="mb-2 font-semibold">{t("পেছনে যা ঘটছে", "What happens behind it")}</h2>
        {log.length === 0 ? (
          <p className="text-sm text-ink-3">{t("ডায়াল করলে এখানে Applink কল দেখাবে।", "Applink calls show up here once you dial.")}</p>
        ) : (
          <ol className="space-y-1.5">
            {log.map((l, i) => (
              <li key={`${l}-${i}`} className={cn("rounded-lg px-3 py-1.5 font-mono text-xs", i === 0 ? "bg-leaf-50 text-leaf-900" : "bg-mist text-ink-2")}>
                {l}
              </li>
            ))}
          </ol>
        )}
        <p className="mt-4 text-sm text-ink-3">
          {t("০ = পিছনে, ০০ = প্রধান মেনু। অনিশ্চিত হলে কখনো টাকা কাটা হয় না।", "0 = back, 00 = main menu. Uncertain paths are never charged.")}
        </p>
      </section>
      </div>
    </div>
  );
}
