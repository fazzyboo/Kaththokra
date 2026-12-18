"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DependencyList } from "react";
import { RetryButton } from "@/components/diagnosis/DiagnosisResult";
import { Notice, Skeleton } from "@/components/ui/Display";
import { isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";

/**
 * Load one admin API resource. `data` is undefined while loading, `error` holds the failure.
 * `reload()` re-runs it; `setData` lets a page apply the result of an action without a refetch.
 */
export function useLoad<T>(fn: () => Promise<T>, deps: DependencyList) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);

  const reload = useCallback(async () => {
    const my = ++seq.current;
    setError(null);
    setData(undefined);
    try {
      const v = await run();
      if (my === seq.current) setData(v);
    } catch (e) {
      if (my === seq.current) setError(e);
    }
  }, [run]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, error, loading: data === undefined && !error, reload, setData };
}

/** Message for a failed admin call (server message when it sent one). */
export function useErrorText() {
  const { t } = useT();
  return (e: unknown) => {
    if (isApiError(e) && e.status === 403) return t("আপনার ভূমিকায় এটি করা যায় না।", "Your role can't do this.");
    if (isApiError(e) && (e.code === "NETWORK" || e.code === "TIMEOUT")) return t("ইন্টারনেট সংযোগ নেই। আবার চেষ্টা করুন।", "No internet connection. Please try again.");
    if (isApiError(e) && e.status < 500 && e.message) return e.message;
    return t("কিছু একটা ভুল হয়েছে। আবার চেষ্টা করুন।", "Something went wrong. Please try again.");
  };
}

/** Error notice with a retry button. */
export function LoadFailed({ error, onRetry, className }: { error: unknown; onRetry: () => void; className?: string }) {
  const text = useErrorText();
  return (
    <div className={className ?? "space-y-3"}>
      <Notice tone="alarm">{text(error)}</Notice>
      <RetryButton onClick={onRetry} />
    </div>
  );
}

/** Skeleton rows while an admin page loads. */
export function Loading({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={className ?? "space-y-3"}>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full" />
      ))}
    </div>
  );
}
