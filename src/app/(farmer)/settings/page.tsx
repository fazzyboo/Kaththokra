"use client";

import Link from "next/link";
import { LangToggle, PageHeader } from "@/components/farmer/Shell";
import { useState } from "react";
import type { FormEvent } from "react";
import { nameCharsText, nameLengthText, profileSaveError } from "@/components/auth/AuthFlow";
import { Button, LinkButton } from "@/components/ui/Button";
import { ListRow, Notice, Panel, SectionTitle, Skeleton } from "@/components/ui/Display";
import { Field, TextInput } from "@/components/ui/Form";
import { isApiError, updateMe } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { cleanEmail, cleanName, EMAIL_MAX, isValidEmail, NAME_MAX, nameProblem } from "@/lib/profile";
import { useSession } from "@/lib/session";

export default function SettingsPage() {
  const { t, d } = useT();
  const { ready, msisdnMasked, subscription } = useSession();

  return (
    <div>
      <PageHeader back="/home" title={t("সেটিংস", "Settings")} />

      <SectionTitle>{t("ভাষা", "Language")}</SectionTitle>
      <Panel className="flex items-center justify-between px-4 py-3.5">
        <span>{t("অ্যাপের ভাষা", "App language")}</span>
        <LangToggle />
      </Panel>

      <SectionTitle className="mt-7">{t("আমার অ্যাকাউন্ট", "My account")}</SectionTitle>
      {!ready ? (
        <Skeleton className="h-36 w-full" />
      ) : msisdnMasked ? (
        <Account />
      ) : (
        <Panel className="flex items-center justify-between gap-3 px-4 py-4">
          <p className="text-ink-2">{t("আপনি সাইন ইন করেননি", "You're not signed in")}</p>
          <LinkButton href="/signin?next=/settings" icon="user">
            {t("সাইন ইন", "Sign in")}
          </LinkButton>
        </Panel>
      )}

      <SectionTitle className="mt-7">{t("আরও", "More")}</SectionTitle>
      <Panel className="divide-y divide-line overflow-hidden">
        <ListRow href="/alerts" icon="bell" tone="neutral" title={t("সতর্কবার্তা", "Alerts")} subtitle={subscription?.status === "REGISTERED" ? t("চালু", "On") : t("বন্ধ", "Off")} />
        <ListRow href="/privacy" icon="shield" tone="neutral" title={t("গোপনীয়তা নীতি", "Privacy policy")} />
        <ListRow href="/terms" icon="file" tone="neutral" title={t("ব্যবহারের শর্ত", "Terms of use")} />
        <ListRow href="/about" icon="info" tone="neutral" title={t("কাঠঠোকরা সম্পর্কে", "About Kaththokra")} />
      </Panel>

      <p className="mt-8 text-center text-xs text-ink-3">
        {t("সংস্করণ", "Version")} 0.1.0.{" "}
        <Link href="/offline" className="underline">
          {t("অফলাইন পাতা", "Offline page")}
        </Link>
      </p>
    </div>
  );
}

/** Name, email (editable), number and sign-out for the signed-in farmer. */
function Account() {
  const { t, d } = useT();
  const { msisdnMasked, fullName, email, signOut } = useSession();
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);

  return (
    <Panel className="px-4 py-4">
      {editing ? (
        <EditProfile
          onCancel={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            setSaved(true);
          }}
        />
      ) : (
        <div className="space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <dl className="min-w-0 space-y-3">
              <div>
                <dt className="text-sm text-ink-3">{t("নাম", "Name")}</dt>
                <dd className="truncate text-lg font-medium">{fullName ?? <span className="text-ink-3">{t("দেওয়া হয়নি", "Not set")}</span>}</dd>
              </div>
              <div>
                <dt className="text-sm text-ink-3">{t("ইমেইল", "Email")}</dt>
                <dd className="truncate">{email ?? <span className="text-ink-3">{t("নেই (ঐচ্ছিক)", "None (optional)")}</span>}</dd>
              </div>
            </dl>
            <Button
              variant="secondary"
              size="sm"
              icon="edit"
              onClick={() => {
                setSaved(false);
                setEditing(true);
              }}
            >
              {t("বদলান", "Edit")}
            </Button>
          </div>
          {saved ? <Notice tone="leaf">{t("সংরক্ষণ হয়েছে", "Saved")}</Notice> : null}
          <div className="flex items-center justify-between gap-3 border-t border-line pt-3.5">
            <div>
              <p className="text-sm text-ink-3">{t("নম্বর", "Number")}</p>
              <p className="text-lg font-medium">{d(msisdnMasked ?? "")}</p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              icon="logout"
              onClick={() => void signOut("farmer").catch(() => undefined)}
            >
              {t("সাইন আউট", "Sign out")}
            </Button>
          </div>
        </div>
      )}
    </Panel>
  );
}

function EditProfile({ onCancel, onSaved }: { onCancel: () => void; onSaved: () => void }) {
  const { t, d } = useT();
  const { fullName, email: savedEmail, refreshFarmer } = useSession();
  const [name, setName] = useState(fullName ?? "");
  const [email, setEmail] = useState(savedEmail ?? "");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const problem = nameProblem(name);
  const emailOk = isValidEmail(email);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (problem || !emailOk) return;
    setBusy(true);
    setError(null);
    try {
      await updateMe({ fullName: cleanName(name), email: cleanEmail(email) });
      await refreshFarmer().catch(() => undefined);
      onSaved();
    } catch (err) {
      if (isApiError(err) && err.status === 401) await refreshFarmer().catch(() => undefined);
      setError(profileSaveError(err, { t, d }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field
        htmlFor="s-name"
        label={t("পুরো নাম", "Full name")}
        error={touched && problem ? (problem === "length" ? nameLengthText(t) : nameCharsText(t)) : undefined}
      >
        <TextInput id="s-name" autoComplete="name" maxLength={NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>
      <Field
        htmlFor="s-email"
        label={
          <>
            {t("ইমেইল", "Email")} <span className="font-normal text-ink-3">({t("ঐচ্ছিক", "optional")})</span>
          </>
        }
        error={touched && !emailOk ? t("ইমেইল ঠিকানাটি ঠিক নেই", "That email address doesn't look right") : undefined}
        hint={t("শুধু রসিদ পাঠানোর জন্য। খালি রাখলে মুছে যাবে।", "For receipts only. Leave empty to remove it.")}
      >
        <TextInput
          id="s-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={EMAIL_MAX}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      {error ? <Notice tone="alarm">{error}</Notice> : null}
      <div className="flex gap-3">
        <Button type="submit" loading={busy} className="flex-1">
          {t("সংরক্ষণ করুন", "Save")}
        </Button>
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          {t("বাতিল", "Cancel")}
        </Button>
      </div>
    </form>
  );
}
