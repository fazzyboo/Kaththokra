"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, LinkButton } from "@/components/ui/Button";
import { KeyValue, Notice, Panel } from "@/components/ui/Display";
import { Icon } from "@/components/ui/Icon";
import { useConfig } from "@/lib/config";
import { upazila } from "@/lib/data";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/session";

/** Every dealer page until an admin approves the shop. The server refuses the dealer APIs too. */
export function PendingDealer() {
  const { t, d } = useT();
  const { helpline } = useConfig();
  const router = useRouter();
  const { dealer, refreshDealer, signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const [checked, setChecked] = useState(false);

  // Approved in the meantime? Look again when the dealer comes back to the app.
  useEffect(() => {
    const look = () => {
      if (document.visibilityState === "visible") void refreshDealer().catch(() => undefined);
    };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [refreshDealer]);

  if (!dealer) return null;
  const u = upazila(dealer.upazila);

  const check = async () => {
    setBusy(true);
    await refreshDealer().catch(() => undefined);
    setBusy(false);
    setChecked(true);
  };

  return (
    <div className="pt-6 lg:mx-auto lg:max-w-xl">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sun-50 text-sun">
        <Icon name="clock" size={32} />
      </span>
      <h1 className="mt-5 font-display text-[1.75rem] leading-tight">{t("অনুমোদনের অপেক্ষায়", "Waiting for approval")}</h1>
      <p className="mt-2 text-ink-2">
        {t(
          "আপনার নিবন্ধন হয়েছে। আমরা আপনার নম্বরে কল করে দোকান নিশ্চিত করব। অনুমোদনের পরে নির্ণয়, বিক্রি ও পোস্টার ব্যবহার করতে পারবেন।",
          "You're signed up. We'll call your number to confirm the shop. After approval you can use diagnosis, sales and the poster.",
        )}
      </p>
      <Panel className="mt-5 px-4">
        <KeyValue
          rows={[
            { k: t("দোকান", "Shop"), v: dealer.shopName },
            { k: t("ডিলার আইডি", "Dealer ID"), v: dealer.dealerId },
            { k: t("উপজেলা", "Upazila"), v: u ? t(u.name) : dealer.upazila },
            { k: t("নম্বর", "Number"), v: d(dealer.msisdn.replace(/^88/, "")) },
          ]}
        />
      </Panel>
      {checked ? <Notice className="mt-4">{t("এখনো অনুমোদন হয়নি।", "Not approved yet.")}</Notice> : null}
      <div className="mt-5 grid gap-3">
        <Button size="lg" block icon="refresh" loading={busy} onClick={check}>
          {t("আবার দেখুন", "Check again")}
        </Button>
        <LinkButton href={`tel:${helpline}`} variant="secondary" block icon="phone">
          {t(`সাহায্যের জন্য ${d(helpline)}`, `Help: ${helpline}`)}
        </LinkButton>
        <Button
          variant="ghost"
          block
          icon="logout"
          onClick={async () => {
            await signOut("dealer").catch(() => undefined);
            router.replace("/dealer/onboard");
          }}
        >
          {t("সাইন আউট", "Sign out")}
        </Button>
      </div>
    </div>
  );
}
