"use client";

import { useState } from "react";
import { RetryButton } from "@/components/diagnosis/DiagnosisResult";
import { Notice } from "@/components/ui/Display";
import { useT } from "@/lib/i18n";
import { useSession } from "@/lib/session";

/**
 * Shown when the sessions could not be loaded (server or network down), so a failed load is
 * not mistaken for "signed out". Retry reloads every session.
 */
export function SessionNotice({ className }: { className?: string }) {
  const { t } = useT();
  const { loadError, reload } = useSession();
  const [busy, setBusy] = useState(false);
  if (!loadError) return null;
  return (
    <div className={className ?? "no-print mt-4 space-y-3"}>
      <Notice tone="sun" title={t("সার্ভারের সাথে যোগাযোগ হচ্ছে না", "Can't reach the server")}>
        {t("ইন্টারনেট দেখে আবার চেষ্টা করুন। ততক্ষণ কিছু তথ্য দেখা না-ও যেতে পারে।", "Check your internet and try again. Some details may be missing until then.")}
      </Notice>
      {busy ? null : (
        <RetryButton
          onClick={() => {
            setBusy(true);
            void reload().finally(() => setBusy(false));
          }}
        />
      )}
    </div>
  );
}
