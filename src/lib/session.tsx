"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { CropId } from "./types";

import { ApiError, apiFetch } from "./api";

/*
  Server-backed session. The server keeps httpOnly cookies:
  - farmer (kk_f): 90-day cookie after one-time number verification (SRS ID-1) → GET /api/me
  - dealer (kk_d): 30-day session after number + PIN (ID-3)                 → GET /api/dealer/me
  - admin  (kk_a): email + password + TOTP (ID-6)                           → GET /api/admin/me
  This provider loads all of them on mount; pages call the refresh functions after a
  sign-in / subscribe step and signOut(kind) to log out.
  Only the Demo scenario stays in localStorage.
*/

export type Subscription = {
  status: "REGISTERED" | "UNREGISTERED" | "PENDING_OTP";
  crops: CropId[];
  upazila: string;
  since: string;
};

export type DealerSession = { shopName: string; upazila: string; msisdn: string; dealerId: string; /** pending = waiting for an admin, nothing works yet */ status: "pending" | "active" };

export type AdminSession = { email: string; name: string; role: "admin" | "agronomist" | "analyst" | "dealer_manager" };

/** Demo switches so every branch of the flow can be shown without a backend. */
export type Scenario = {
  diagnosis: "confident" | "uncertain" | "retake" | "healthy";
  payment: "success" | "wrong_once" | "low_balance" | "expired" | "slow";
};

export type Me = {
  msisdnMasked: string;
  msisdnLast4: string;
  msisdnLocal: string;
  fullName: string | null;
  email: string | null;
  /** false = signed in, but sign-up stopped before the name was saved */
  profileComplete: boolean;
};

export type SessionKind = "farmer" | "dealer" | "admin";

type SessionState = {
  /** true once the first load of every session finished (signed in or not) */
  ready: boolean;
  /** set when a session could not be loaded for a reason other than "not signed in" */
  loadError: ApiError | null;
  /** reload every session (for a retry button) */
  reload: () => Promise<void>;
  /** farmer number, e.g. "019••••5678" (display) */
  msisdnMasked: string | null;
  /** farmer number, local 11-digit form, e.g. "01912345678" (prefill inputs) */
  msisdnLocal: string | null;
  /** farmer profile (null when signed out or not saved yet) */
  fullName: string | null;
  email: string | null;
  /** signed in and the name is saved */
  profileComplete: boolean;
  /** reload the farmer session and their subscription (after number verification) */
  refreshFarmer: () => Promise<void>;
  signOut: (kind?: SessionKind) => Promise<void>;
  subscription: Subscription | null;
  refreshSubscription: () => Promise<void>;
  dealer: DealerSession | null;
  refreshDealer: () => Promise<void>;
  admin: AdminSession | null;
  refreshAdmin: () => Promise<void>;
  scenario: Scenario;
  setScenario: (s: Partial<Scenario>) => void;
};

const DEFAULT_SCENARIO: Scenario = { diagnosis: "confident", payment: "success" };

const Ctx = createContext<SessionState | null>(null);

function load<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function save(key: string, value: unknown) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

/** GET a session endpoint: 401/403 → null (signed out / paused); other failures are thrown. */
async function fetchSession<T>(path: string): Promise<T | null> {
  try {
    return await apiFetch<T | null>(path, { cache: "no-store" });
  } catch (e) {
    if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return null;
    throw e;
  }
}

const LOGOUT: Record<SessionKind, string> = {
  farmer: "/api/auth/logout",
  dealer: "/api/dealer/logout",
  admin: "/api/admin/logout",
};

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [subscription, setSub] = useState<Subscription | null>(null);
  const [dealer, setDealerState] = useState<DealerSession | null>(null);
  const [admin, setAdminState] = useState<AdminSession | null>(null);
  const [scenario, setScenarioState] = useState<Scenario>(DEFAULT_SCENARIO);

  /** Runs one loader; keeps the previous value on failure and records the error. */
  const run = useCallback(async <T,>(path: string, set: (v: T | null) => void) => {
    try {
      set(await fetchSession<T>(path));
    } catch (e) {
      setLoadError(e instanceof ApiError ? e : new ApiError(0, "NETWORK", "Network error"));
      throw e;
    }
  }, []);

  const refreshSubscription = useCallback(() => run<Subscription>("/api/subscription", setSub), [run]);
  const refreshDealer = useCallback(() => run<DealerSession>("/api/dealer/me", setDealerState), [run]);
  const refreshAdmin = useCallback(() => run<AdminSession>("/api/admin/me", setAdminState), [run]);
  const refreshFarmer = useCallback(async () => {
    await Promise.all([run<Me>("/api/me", setMe), refreshSubscription()]);
  }, [run, refreshSubscription]);

  const reload = useCallback(async () => {
    setLoadError(null);
    await Promise.allSettled([refreshFarmer(), refreshDealer(), refreshAdmin()]);
    setReady(true);
  }, [refreshFarmer, refreshDealer, refreshAdmin]);

  useEffect(() => {
    setScenarioState({ ...DEFAULT_SCENARIO, ...load<Partial<Scenario>>("kk.scenario", {}) });
    void reload();
  }, [reload]);

  const signOut = useCallback(async (kind: SessionKind = "farmer") => {
    try {
      await apiFetch(LOGOUT[kind], { method: "POST" });
    } finally {
      // Clear locally even if the call failed; the cookie expires on its own.
      if (kind === "farmer") {
        setMe(null);
        setSub(null);
      } else if (kind === "dealer") setDealerState(null);
      else setAdminState(null);
    }
  }, []);

  const setScenario = useCallback((s: Partial<Scenario>) => {
    setScenarioState((prev) => {
      const next = { ...prev, ...s };
      save("kk.scenario", next);
      return next;
    });
  }, []);

  const value = useMemo<SessionState>(
    () => ({
      ready,
      loadError,
      reload,
      msisdnMasked: me?.msisdnMasked ?? null,
      msisdnLocal: me?.msisdnLocal ?? null,
      fullName: me?.fullName ?? null,
      email: me?.email ?? null,
      profileComplete: !!me?.profileComplete,
      refreshFarmer,
      signOut,
      subscription,
      refreshSubscription,
      dealer,
      refreshDealer,
      admin,
      refreshAdmin,
      scenario,
      setScenario,
    }),
    [ready, loadError, reload, me, refreshFarmer, signOut, subscription, refreshSubscription, dealer, refreshDealer, admin, refreshAdmin, scenario, setScenario],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useSession must be used inside SessionProvider");
  return v;
}
