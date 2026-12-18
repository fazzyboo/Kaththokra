"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { apiFetch } from "./api";
import { CONFIDENCE_GATE, HELPLINE, PRICE_RX, PRICE_SUB_MONTHLY, USSD_CODE } from "./data";

/*
  Public settings from GET /api/config (admin Settings page edits them).
  Loaded once per page load; until it arrives (or if it fails) the constants in data.ts are used.
*/

/**
 * Public base URL for links and QR codes (NEXT_PUBLIC_APP_URL, inlined at build).
 * Falls back to the current origin when the variable is not set.
 */
export function appUrl(): string {
  const env = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/+$/, "");
  if (env) return env;
  return typeof window !== "undefined" ? window.location.origin : "";
}

export type PublicConfig = {
  priceRx: number;
  priceSubMonthly: number;
  confidenceGate: number;
  ussdCode: string;
  helpline: string;
};

export const FALLBACK_CONFIG: PublicConfig = {
  priceRx: PRICE_RX,
  priceSubMonthly: PRICE_SUB_MONTHLY,
  confidenceGate: CONFIDENCE_GATE,
  ussdCode: USSD_CODE,
  helpline: HELPLINE,
};

type ConfigState = PublicConfig & {
  /** true once /api/config answered (successfully or not) */
  loaded: boolean;
  /** true when the last load failed and fallback values are shown */
  failed: boolean;
  reload: () => Promise<void>;
};

const Ctx = createContext<ConfigState | null>(null);

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<PublicConfig>(FALLBACK_CONFIG);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    try {
      const c = await apiFetch<Partial<PublicConfig>>("/api/config");
      setConfig({ ...FALLBACK_CONFIG, ...c });
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const value = useMemo<ConfigState>(() => ({ ...config, loaded, failed, reload }), [config, loaded, failed, reload]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useConfig() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useConfig must be used inside ConfigProvider");
  return v;
}
