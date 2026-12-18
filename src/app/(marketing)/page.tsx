import type { Metadata } from "next";
import Link from "next/link";
import { redirect, unstable_rethrow } from "next/navigation";
import type { ReactNode } from "react";
import { CropGlyph } from "@/components/CropGlyph";
import { LinkButton } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { IconName } from "@/components/ui/Icon";
import { CROPS, SMS_KEYWORDS } from "@/lib/data";
import { APP_HOME } from "@/lib/nav";
import { optionalFarmer } from "@/server/auth/session";
import { log } from "@/server/lib/log";
import { getLandingConfig } from "./config";
import { Bi, bnDigits, taka } from "./Bi";

// Reads the session cookie on every request.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "কাঠঠোকরা – Kaththokra | ফসলের রোগ নির্ণয়" },
  description:
    "পাতার ছবি তুলে ধান, আলু ও টমেটোর রোগ জানুন, বিনামূল্যে। Photograph a rice, potato or tomato leaf and know the disease, free.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "bn_BD",
    siteName: "কাঠঠোকরা – Kaththokra",
    title: "কাঠঠোকরা – পাতার ছবি তুলুন, রোগ জানুন",
    description: "ধান, আলু ও টমেটোর রোগ বিনামূল্যে জানুন। Know rice, potato and tomato diseases from one leaf photo, free.",
  },
};

/** A valid farmer cookie → straight to the app. A database error just shows the page. */
async function signedIn(): Promise<boolean> {
  try {
    return !!(await optionalFarmer());
  } catch (err) {
    unstable_rethrow(err); // let Next's own signals (dynamic rendering, redirects) through
    log.warn("landing.session_check_failed", { err: err instanceof Error ? err.message : String(err) });
    return false;
  }
}

export default async function LandingPage() {
  const [isFarmer, config] = await Promise.all([signedIn(), getLandingConfig()]);
  if (isFarmer) redirect(APP_HOME); // outside try: redirect() throws by design

  const rx = taka(config.priceRx);
  const sub = taka(config.priceSubMonthly);
  const { ussdCode, helpline } = config;

  return (
    <main>
      {/* ---------------------------------------------------------------- hero */}
      <section className="mx-auto grid max-w-5xl items-center gap-8 px-4 pb-12 pt-8 md:grid-cols-[1.15fr_1fr] md:pt-16">
        <div>
          <h1 className="font-display text-[2.3rem] leading-[1.12] text-ink md:text-[3.1rem]">
            <Bi
              bn={
                <>
                  পাতার ছবি তুলুন,
                  <br />
                  রোগ জানুন
                </>
              }
              en={
                <>
                  Photograph a leaf,
                  <br />
                  know the disease
                </>
              }
            />
          </h1>
          <p className="mt-4 max-w-md text-[1.08rem] leading-relaxed text-ink-2">
            <Bi
              bn={`রোগের নাম জানা বিনামূল্যে। চিকিৎসার পরামর্শ মাত্র ${rx.bn}, বাংলালিংক ব্যালেন্স থেকে।`}
              en={`The disease name is free. Treatment advice for ${rx.en}, from your Banglalink balance.`}
            />
          </p>
          <div className="mt-7 grid gap-3 sm:max-w-sm">
            <LinkButton href="/diagnose" size="lg" icon="camera" block>
              <Bi bn="বিনামূল্যে পাতা পরীক্ষা করুন" en="Check a leaf for free" />
            </LinkButton>
            <LinkButton href="/signin" size="lg" variant="secondary" block>
              <Bi bn="সাইন ইন / অ্যাকাউন্ট খুলুন" en="Sign in / Create account" />
            </LinkButton>
          </div>
        </div>
        <LeafRings />
      </section>

      {/* ---------------------------------------------------------------- how it works */}
      <Section title={<Bi bn="কীভাবে কাজ করে" en="How it works" />} tint>
        <ol className="grid gap-4 md:grid-cols-3">
          <StepCard
            n={1}
            icon="camera"
            title={<Bi bn="পাতার ছবি তুলুন" en="Take a photo" />}
            body={<Bi bn="ধান, আলু বা টমেটোর অসুস্থ একটি পাতা।" en="One sick rice, potato or tomato leaf." />}
          />
          <StepCard
            n={2}
            icon="leaf"
            title={<Bi bn="রোগের নাম জানুন, বিনামূল্যে" en="See the disease name, free" />}
            body={<Bi bn="কয়েক সেকেন্ডে। কতটা নিশ্চিত, তা-ও দেখাবে।" en="In seconds, with how sure we are." />}
          />
          <StepCard
            n={3}
            icon="sms"
            title={<Bi bn={`${rx.bn} দিয়ে প্রেসক্রিপশন নিন`} en={`Get the prescription for ${rx.en}`} />}
            body={
              <Bi
                bn="SMS-এ আসা কোড দিলে ব্যালেন্স থেকে কাটা হয়। ওষুধ ও মাত্রা SMS-এ আসে।"
                en="Enter the code from the SMS to pay from your balance. Medicine and dose come by SMS."
              />
            }
          />
        </ol>
      </Section>

      {/* ---------------------------------------------------------------- crops */}
      <Section title={<Bi bn="যে ফসলের রোগ চেনে" en="Crops covered" />}>
        <ul className="flex flex-wrap gap-3">
          {CROPS.map((c) => (
            <li key={c.id}>
              <Link
                href={`/diseases#${c.id}`}
                className="inline-flex h-14 items-center gap-2.5 rounded-full border border-line-2 bg-paper pl-2 pr-5 text-[1.05rem] font-medium text-ink hover:border-leaf-400 hover:bg-leaf-50/50"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-mist">
                  <CropGlyph crop={c.id} size={28} />
                </span>
                <Bi bn={c.name.bn} en={c.name.en} />
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[0.95rem] text-ink-2">
          <Link href="/diseases" className="font-medium text-leaf-700 underline underline-offset-2">
            <Bi bn="সব রোগের লক্ষণ দেখুন" en="See the signs of every disease" />
          </Link>
        </p>
      </Section>

      {/* ---------------------------------------------------------------- no smartphone */}
      <Section title={<Bi bn="স্মার্টফোন নেই?" en="No smartphone?" />} tint>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="flex gap-4">
            <IconDisc name="keypad" />
            <div>
              <p className="text-[1.05rem] leading-relaxed">
                <Bi
                  bn={
                    <>
                      যেকোনো বাংলালিংক ফোন থেকে <Code>{ussdCode}</Code> ডায়াল করুন। লক্ষণ বেছে রোগ জানুন, প্রেসক্রিপশন আসবে SMS-এ।
                    </>
                  }
                  en={
                    <>
                      Dial <Code>{ussdCode}</Code> from any Banglalink phone. Pick the symptoms to find the disease; the prescription comes by SMS.
                    </>
                  }
                />
              </p>
              <Link href="/ussd" className="mt-2 inline-flex min-h-10 items-center text-[0.95rem] font-medium text-leaf-700 underline underline-offset-2">
                <Bi bn="কীভাবে কাজ করে দেখুন" en="See how it works" />
              </Link>
            </div>
          </div>
          <div>
            <p className="mb-2 text-[0.95rem] font-medium text-ink-2">
              <Bi bn="শর্টকোডে SMS কি-ওয়ার্ড" en="SMS keywords to the short code" />
            </p>
            <ul className="divide-y divide-line rounded-2xl border border-line bg-paper">
              {SMS_KEYWORDS.map((k) => (
                <li key={k.k} className="flex items-center justify-between gap-3 px-4 py-2.5">
                  <Code>{k.k}</Code>
                  <span className="text-right text-sm text-ink-2">
                    <Bi bn={k.bn} en={k.en} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      {/* ---------------------------------------------------------------- alerts */}
      <Section>
        <div className="flex flex-col gap-5 rounded-sheet bg-leaf-700 px-5 py-6 text-white md:flex-row md:items-center md:justify-between md:px-8">
          <div className="flex gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/15">
              <Icon name="bell" size={24} />
            </span>
            <div>
              <h2 className="font-display text-[1.5rem] leading-tight">
                <Bi bn="রোগ ছড়ানোর আগেই খবর" en="Outbreak alerts" />
              </h2>
              <p className="mt-1 leading-relaxed text-white/85">
                <Bi
                  bn={`আপনার উপজেলায় রোগ বাড়লে SMS-এ জানাবো। মাসে ${sub.bn}।`}
                  en={`An SMS when disease rises in your upazila. ${sub.en} a month.`}
                />
              </p>
            </div>
          </div>
          <Link
            href="/alerts"
            className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 font-medium text-leaf-800 hover:bg-leaf-50"
          >
            <Bi bn="সতর্কবার্তা চালু করুন" en="Turn on alerts" />
            <Icon name="chevronRight" size={20} />
          </Link>
        </div>
      </Section>

      {/* ---------------------------------------------------------------- trust */}
      <Section title={<Bi bn="কেন ভরসা করবেন" en="Why trust it" />} tint>
        <ul className="grid gap-4 sm:grid-cols-2">
          <Trust
            icon="shield"
            title={<Bi bn="চিকিৎসা এখনো ডেমো তথ্য" en="Treatments are demo data" />}
            body={<Bi bn="আসল ব্যবহারের আগে কৃষিবিদ প্রতিটি মাত্রা অনুমোদন করবেন। ততদিন প্রেসক্রিপশনে ডেমো লেখা থাকে।" en="An agronomist must approve every dose before real use. Until then, prescriptions are marked as demo." />}
          />
          <Trust
            icon="check"
            title={<Bi bn="নিশ্চিত না হলে টাকা নয়" en="Not sure? No charge" />}
            body={
              <Bi
                bn="ফল নিশ্চিত না হলে টাকা কাটা হয় না। কৃষিবিদ বিনামূল্যে দেখে দেন।"
                en="You're never charged when the result is uncertain. An agronomist looks, free."
              />
            }
          />
          <Trust
            icon="wallet"
            title={<Bi bn="মোবাইল ব্যালেন্স থেকে" en="Pay from mobile balance" />}
            body={<Bi bn="কার্ড লাগে না। কোড দিলে তবেই কাটা হয়।" en="No card needed. Charged only after you enter the code." />}
          />
          <Trust
            icon="phone"
            title={<Bi bn="জরুরি হলে ফোন করুন" en="Urgent? Call" />}
            body={
              <a href={`tel:${helpline}`} className="font-medium text-leaf-700 underline underline-offset-2">
                <Bi bn={`কৃষি কল সেন্টার ${bnDigits(helpline)}`} en={`Krishi Call Centre ${helpline}`} />
              </a>
            }
          />
        </ul>
      </Section>

      {/* ---------------------------------------------------------------- dealers */}
      <Section>
        <div className="flex flex-col gap-4 rounded-sheet border border-line px-5 py-6 md:flex-row md:items-center md:justify-between md:px-8">
          <div className="flex gap-4">
            <IconDisc name="store" />
            <div>
              <h2 className="text-[1.2rem] font-semibold">
                <Bi bn="কৃষি উপকরণ বিক্রেতা?" en="Are you an agro-dealer?" />
              </h2>
              <p className="mt-1 leading-relaxed text-ink-2">
                <Bi
                  bn="দোকানেই কৃষকের পাতা পরীক্ষা করুন। প্রতিটি বিক্রিত প্রেসক্রিপশনে কমিশন পান।"
                  en="Check farmers' leaves at your shop. Earn commission on every prescription sold."
                />
              </p>
            </div>
          </div>
          <LinkButton href="/dealer/onboard" variant="secondary" iconRight="chevronRight" className="shrink-0">
            <Bi bn="ডিলার হিসেবে যোগ দিন" en="Join as a dealer" />
          </LinkButton>
        </div>
        <p className="mt-8 text-center text-xs leading-relaxed text-ink-3">
          <Bi
            bn="বাংলালিংক Applink-এর উপর তৈরি: OTP, CaaS, SMS, Subscription, USSD"
            en="Built on Banglalink Applink: OTP, CaaS, SMS, Subscription, USSD"
          />
        </p>
      </Section>
    </main>
  );
}

/* ---------------------------------------------------------------- pieces */

function Section({ title, tint, children }: { title?: ReactNode; tint?: boolean; children: ReactNode }) {
  return (
    <section className={tint ? "bg-mist/60" : undefined}>
      <div className="mx-auto max-w-5xl px-4 py-10">
        {title ? <h2 className="mb-5 font-display text-[1.7rem] leading-tight text-ink">{title}</h2> : null}
        {children}
      </div>
    </section>
  );
}

function StepCard({ n, icon, title, body }: { n: number; icon: IconName; title: ReactNode; body: ReactNode }) {
  return (
    <li className="flex gap-4 rounded-2xl border border-line bg-paper px-4 py-4">
      <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-leaf-50 text-leaf-700">
        <Icon name={icon} size={24} />
        <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-ink text-xs font-semibold text-white">
          <Bi bn={bnDigits(n)} en={String(n)} />
        </span>
      </span>
      <div>
        <h3 className="text-[1.08rem] font-semibold leading-snug">{title}</h3>
        <p className="mt-1 text-[0.95rem] leading-relaxed text-ink-2">{body}</p>
      </div>
    </li>
  );
}

function Trust({ icon, title, body }: { icon: IconName; title: ReactNode; body: ReactNode }) {
  return (
    <li className="flex gap-4">
      <IconDisc name={icon} />
      <div>
        <h3 className="text-[1.05rem] font-semibold">{title}</h3>
        <p className="mt-0.5 text-[0.95rem] leading-relaxed text-ink-2">{body}</p>
      </div>
    </li>
  );
}

function IconDisc({ name }: { name: IconName }) {
  return (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-leaf-50 text-leaf-700">
      <Icon name={name} size={24} />
    </span>
  );
}

function Code({ children }: { children: ReactNode }) {
  return <code className="whitespace-nowrap rounded-md bg-mist px-2 py-0.5 text-[0.92em] font-semibold text-ink">{children}</code>;
}

/** Tree rings around a spotted leaf: the app's diagnose motif, as one small inline SVG. */
function LeafRings() {
  return (
    <div className="mx-auto w-full max-w-[19rem] md:max-w-[22rem]" aria-hidden="true">
      <svg viewBox="0 0 300 300" className="h-auto w-full">
        <ellipse cx="150" cy="151" rx="146" ry="143" fill="none" stroke="var(--color-leaf-100)" strokeWidth="1.5" />
        <ellipse cx="149" cy="150" rx="128" ry="126" fill="none" stroke="var(--color-leaf-100)" strokeWidth="2" />
        <ellipse cx="151" cy="149" rx="111" ry="109" fill="none" stroke="var(--color-leaf-200)" strokeWidth="1.5" />
        <ellipse cx="150" cy="150.5" rx="95" ry="94" fill="var(--color-leaf-50)" stroke="var(--color-leaf-200)" strokeWidth="1.5" />
        <g transform="rotate(-28 150 150)">
          <path d="M150 78c38 22 52 52 46 84-6 30-26 50-46 60-20-10-40-30-46-60-6-32 8-62 46-84z" fill="var(--color-leaf-500)" />
          <path d="M150 86v138" stroke="var(--color-leaf-800)" strokeWidth="3" strokeLinecap="round" />
          <path
            d="M150 120l-24-14M150 120l24-14M150 150l-30-14M150 150l30-14M150 180l-26-12M150 180l26-12"
            stroke="var(--color-leaf-700)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <ellipse cx="128" cy="138" rx="9" ry="6" fill="#c99a2e" stroke="var(--color-bark)" strokeWidth="1.5" />
          <ellipse cx="172" cy="166" rx="7" ry="5" fill="#c99a2e" stroke="var(--color-bark)" strokeWidth="1.5" />
          <circle cx="164" cy="118" r="4" fill="#c99a2e" stroke="var(--color-bark)" strokeWidth="1.2" />
        </g>
        <circle cx="236" cy="74" r="20" fill="var(--color-ink)" />
        <path d="M229 74l5 5 10-10" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}
