"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/farmer/Shell";
import { Button, LinkButton } from "@/components/ui/Button";
import { KeyValue, Notice, Panel } from "@/components/ui/Display";
import { Field, PhoneInput, TextArea } from "@/components/ui/Form";
import { Icon } from "@/components/ui/Icon";
import { isApiError, queueForReview } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { normalizeMsisdn } from "@/lib/phone";
import { useSession } from "@/lib/session";

/** Send an uncertain case to the agronomist review queue (DX-5, ADM-4). Always free. */
export function ReviewRequest({ id, base }: { id: string; base: string }) {
  const { t, d } = useT();
  const { msisdnLocal } = useSession();
  const [phone, setPhone] = useState(msisdnLocal ?? "");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const normalized = normalizeMsisdn(phone);
  const valid = normalized !== null;
  const home = base.startsWith("/dealer") ? "/dealer" : "/home";

  // The session loads after mount; prefill once it arrives unless the user already typed.
  useEffect(() => {
    if (msisdnLocal) setPhone((cur) => cur || msisdnLocal);
  }, [msisdnLocal]);

  const submit = async () => {
    if (!normalized) return;
    setBusy(true);
    setError(null);
    try {
      const r = await queueForReview(id, normalized, note);
      setTicket(r.ticket);
    } catch (e) {
      if (isApiError(e) && e.code === "CONFLICT")
        setError(t("শুধু অনিশ্চিত ফলাফল কৃষিবিদের কাছে পাঠানো যায়।", "Only uncertain results can be sent to an agronomist."));
      else if (isApiError(e) && e.status === 404) setError(t("এই ফলাফল পাওয়া যায়নি।", "This result was not found."));
      else setError(t("পাঠানো যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।", "Couldn't send. Check your internet and try again."));
    } finally {
      setBusy(false);
    }
  };

  if (ticket) {
    return (
      <div className="pt-8 text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-leaf-50 text-leaf-700">
          <Icon name="check" size={32} />
        </span>
        <h1 className="mt-5 font-display text-[1.75rem]">{t("কৃষিবিদের কাছে পাঠানো হয়েছে", "Sent to an agronomist")}</h1>
        <p className="mx-auto mt-2 max-w-xs text-ink-2">
          {t("উত্তর SMS-এ পাবেন, সাধারণত ২৪ ঘণ্টার মধ্যে। এর জন্য কোনো টাকা লাগবে না।", "You'll get the answer by SMS, usually within 24 hours. It's free.")}
        </p>
        <Panel className="mx-auto mt-6 max-w-sm px-4 text-left">
          <KeyValue
            rows={[
              { k: t("টিকিট", "Ticket"), v: ticket },
              { k: t("নম্বর", "Number"), v: d(phone) },
            ]}
          />
        </Panel>
        <LinkButton href={home} variant="secondary" size="lg" className="mt-6">
          {t("হোমে ফিরুন", "Back to home")}
        </LinkButton>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        back={`${base}/${id}`}
        title={t("কৃষিবিদকে দেখান", "Ask an agronomist")}
        subtitle={t("আমাদের কৃষিবিদ আপনার ছবি দেখে SMS-এ উত্তর দেবেন।", "Our agronomist will look at your photo and reply by SMS.")}
      />
      <div className="space-y-5">
        <Field label={t("উত্তর পাওয়ার নম্বর", "Number for the reply")} htmlFor="rv-phone" error={phone.length >= 11 && !valid ? t("বাংলালিংক নম্বর দিন (০১৯ বা ০১৪)", "Enter a Banglalink number (019 or 014)") : undefined}>
          <PhoneInput id="rv-phone" value={phone} onChange={setPhone} invalid={phone.length >= 11 && !valid} />
        </Field>
        <Field label={t("কিছু বলতে চান? (ঐচ্ছিক)", "Anything to add? (optional)")} htmlFor="rv-note" hint={t("যেমন: কত দিন ধরে, কতটা জমিতে", "e.g. how long, how much of the field")}>
          <TextArea id="rv-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
        </Field>
        <Notice icon="wallet">{t("এই সেবা বিনামূল্যে।", "This is free.")}</Notice>
        {error ? <Notice tone="alarm">{error}</Notice> : null}
        <Button size="lg" block icon={error ? "refresh" : "send"} disabled={!valid} loading={busy} onClick={submit}>
          {error ? t("আবার চেষ্টা করুন", "Try again") : t("পাঠান", "Send for review")}
        </Button>
      </div>
    </div>
  );
}
