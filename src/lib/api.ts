/*
  Mock client for the internal REST API (SRS §5.3). Each function mirrors one endpoint so the
  real fetch calls can replace the bodies later without touching the pages.

    POST /api/diagnose                → diagnose()
    GET  /api/diagnose/{id}           → getDiagnosis()
    POST /api/diagnose/{id}/answer    → answerClarify()
    POST /api/diagnose/{id}/review    → queueForReview()
    POST /api/pay/initiate            → initiatePayment()
    POST /api/pay/{id}/otp            → submitPaymentOtp()
    GET  /api/pay/{id}                → getPayment()
    POST /api/auth/otp/request|verify → requestVerifyOtp() / verifyNumber()
    PATCH /api/me                     → updateMe()
    POST /api/me/kyc                  → submitKyc()
    GET  /api/prescriptions[/{ref}]   → getMyPrescriptions() / getPrescription()
    POST /api/prescriptions/{ref}/resend → resendPrescription()
    POST /api/subscribe[/verify]      → subscribe() / verifySubscription()
    POST /api/unsubscribe             → unsubscribe()
    POST /api/ussd/simulate           → simulateUssd()
    POST /api/dealer/onboard|signin   → dealerSignUp() / dealerSignIn()
    POST /api/dealer/pin-reset        → dealerResetPin()
    GET  /api/dealer/stats|sales      → getDealerStats() / getDealerSales()
    /api/admin/*                      → admin functions at the end of this file
*/
import type { Tx } from "./i18n";
import type { DealerSale } from "./dealer-data";
import type {
  AdminKpis,
  AdminRole,
  AdminSettings,
  AlertItem,
  DealerPinReset,
  DealerRow,
  Heatmap,
  KbDetail,
  KbListRow,
  KbPatch,
  LedgerRow,
  LogEntry,
  LogFilter,
  ModelInfo,
  PaymentsFilter,
  ReconcileResult,
  ReviewDetail,
  ReviewItem,
  SubRow,
  TeamAdded,
  TeamRow,
} from "./admin-types";
import type { PackageInput, PackageRow } from "./package-types";
import type { ChatReply, ChatTurn, KbSourceDetail, KbSourceRow } from "./rag-types";
import type { AdminSession, DealerSession, Me, Subscription } from "./session";
import type { CropId, Diagnosis, PaymentStatus, Prescription } from "./types";

/* ---------------- HTTP client ---------------- */

export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

/** Thrown for every non-2xx response (`{ error: { code, message, ...details } }`) and for network failures (status 0). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly data: Record<string, unknown>;
  constructor(status: number, code: string, message: string, data: Record<string, unknown> = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.data = data;
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

function scenarioHeader(): string | null {
  if (!DEMO_MODE) return null;
  try {
    return window.localStorage.getItem("kk.scenario");
  } catch {
    return null;
  }
}

/**
 * fetch() for our own API: sends cookies, adds the Demo scenario header in demo mode,
 * serialises `json` bodies, parses JSON and throws ApiError on `{ error }` responses.
 */
/** Default request timeout; slow endpoints (photo diagnosis, reconcile) pass their own. */
const DEFAULT_TIMEOUT_MS = 20_000;

export async function apiFetch<T = unknown>(path: string, init: RequestInit & { json?: unknown; timeoutMs?: number } = {}): Promise<T> {
  const { json, headers: h, timeoutMs = DEFAULT_TIMEOUT_MS, signal, ...rest } = init;
  const headers = new Headers(h);
  if (json !== undefined) headers.set("content-type", "application/json");
  if (!headers.has("accept")) headers.set("accept", "application/json");
  const scenario = scenarioHeader();
  if (scenario) headers.set("x-kk-scenario", scenario);

  // Never spin forever: abort after timeoutMs (or when the caller's signal aborts).
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort("timeout"), timeoutMs);
  signal?.addEventListener("abort", () => ctrl.abort(signal.reason));

  let res: Response;
  try {
    res = await fetch(path, {
      credentials: "same-origin",
      ...rest,
      headers,
      signal: ctrl.signal,
      ...(json !== undefined ? { body: JSON.stringify(json) } : {}),
    });
  } catch {
    clearTimeout(timer);
    if (ctrl.signal.aborted && ctrl.signal.reason === "timeout") throw new ApiError(0, "TIMEOUT", "Request timed out");
    throw new ApiError(0, "NETWORK", "Network error");
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text();
  let body: unknown = undefined;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = undefined;
    }
  }

  const err = body && typeof body === "object" && "error" in body ? (body as { error: unknown }).error : undefined;
  if (!res.ok || err) {
    const e = (err && typeof err === "object" ? err : {}) as Record<string, unknown>;
    const code = typeof e.code === "string" ? e.code : `HTTP_${res.status}`;
    const message = typeof e.message === "string" ? e.message : res.statusText || "Request failed";
    throw new ApiError(res.status, code, message, e);
  }
  return body as T;
}

/* ---------------- Diagnosis ---------------- */

/** Diagnosis as the API returns it: plus the prescription ref once paid and the review ticket once queued. */
export type DiagnosisView = Diagnosis & { prescriptionRef?: string; reviewTicket?: string };

/** POST /api/diagnose — multipart crop + image (+ consent, upazila) → free part of the diagnosis. */
export async function diagnose(
  crop: CropId,
  image: Blob,
  opts?: { consent?: boolean; upazila?: string },
): Promise<DiagnosisView> {
  const form = new FormData();
  form.set("crop", crop);
  form.set("image", image, "leaf.jpg");
  form.set("consent", opts?.consent ? "true" : "false");
  if (opts?.upazila) form.set("upazila", opts.upazila);
  return apiFetch<DiagnosisView>("/api/diagnose", { method: "POST", body: form, timeoutMs: 45_000 });
}

/** GET /api/diagnose/{id} → the diagnosis, or null when it doesn't exist (404 / bad id). Other errors throw. */
export async function getDiagnosis(id: string): Promise<DiagnosisView | null> {
  try {
    return await apiFetch<DiagnosisView>(`/api/diagnose/${encodeURIComponent(id)}`, { cache: "no-store" });
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || (e.status === 400 && e.code === "VALIDATION_ERROR"))) return null;
    throw e;
  }
}

/** POST /api/diagnose/{id}/answer — answers re-rank the candidates on the server (DX-5). */
export async function answerClarify(id: string, answers: Record<string, number>): Promise<DiagnosisView> {
  return apiFetch<DiagnosisView>(`/api/diagnose/${encodeURIComponent(id)}/answer`, { method: "POST", json: { answers } });
}

/** POST /api/diagnose/{id}/review — send an uncertain case to the agronomist queue (always free). */
export async function queueForReview(id: string, msisdn: string, note?: string): Promise<{ ticket: string }> {
  const n = note?.trim();
  return apiFetch<{ ticket: string }>(`/api/diagnose/${encodeURIComponent(id)}/review`, {
    method: "POST",
    json: { msisdn, ...(n ? { note: n } : {}) },
  });
}

/* ---------------- Payment (CaaS) ---------------- */

export type PayInit = { paymentId: string; otpExpiresAt: string };

/** POST /api/pay/initiate { diagnosisId, msisdn } → sends the CaaS code. 409 NOT_PAYABLE, 429 RATE_LIMITED. */
export async function initiatePayment(diagnosisId: string, msisdn: string): Promise<PayInit> {
  return apiFetch<PayInit>("/api/pay/initiate", { method: "POST", json: { diagnosisId, msisdn } });
}

/**
 * POST /api/pay/{id}/otp { code } → { result: "accepted" }.
 * Throws ApiError: 400 WRONG_CODE { attemptsLeft } · 402 E1308 (low balance) · 410 EXPIRED · 423 LOCKED · 409 CONFLICT.
 */
export async function submitPaymentOtp(paymentId: string, code: string): Promise<{ result: "accepted" }> {
  return apiFetch<{ result: "accepted" }>(`/api/pay/${encodeURIComponent(paymentId)}/otp`, { method: "POST", json: { code } });
}

export type PaymentState = {
  /** PAID / FULFILLED / DELIVERED collapse to "PAID" */
  status: PaymentStatus;
  stage: PaymentStatus;
  prescriptionRef?: string;
  failureCode?: string;
};

/** GET /api/pay/{id}: polled; only the charging notification (S1000) makes it PAID. */
export async function getPayment(paymentId: string): Promise<PaymentState> {
  return apiFetch<PaymentState>(`/api/pay/${encodeURIComponent(paymentId)}`, { cache: "no-store" });
}

/* ---------------- Farmer sign-in: number + 4-digit PIN ---------------- */

/** POST /api/auth/pin/check { msisdn } → { exists }: sign in (true) or create an account (false). */
export async function checkPinAccount(msisdn: string): Promise<{ exists: boolean }> {
  return apiFetch<{ exists: boolean }>("/api/auth/pin/check", { method: "POST", json: { msisdn } });
}

/**
 * POST /api/auth/pin { msisdn, pin, mode } → sign-in result and the 90-day farmer cookie.
 * 401 WRONG_PIN { attemptsLeft } · 404 NO_ACCOUNT · 409 ACCOUNT_EXISTS · 429 RATE_LIMITED.
 */
export async function pinSignIn(
  msisdn: string,
  pin: string,
  mode: "signin" | "signup",
): Promise<{ msisdnMasked: string; isNewUser: boolean; profileComplete: boolean }> {
  return apiFetch("/api/auth/pin", { method: "POST", json: { msisdn, pin, mode } });
}

/* ---------------- Number verification (OTP API) ---------------- */

/** POST /api/auth/otp/request { msisdn } → { requestId }. 429 RATE_LIMITED { retryAfter }. */
export async function requestVerifyOtp(msisdn: string): Promise<{ requestId: string }> {
  return apiFetch<{ requestId: string }>("/api/auth/otp/request", { method: "POST", json: { msisdn } });
}

/**
 * POST /api/auth/otp/verify { requestId, code } → sign-in result and the 90-day farmer cookie.
 * isNewUser = this verify created the account; profileComplete = a name is saved.
 */
export async function verifyNumber(requestId: string, code: string): Promise<{ msisdnMasked: string; isNewUser: boolean; profileComplete: boolean }> {
  return apiFetch("/api/auth/otp/verify", { method: "POST", json: { requestId, code } });
}

/**
 * POST /api/me/kyc → finishes sign-up (name + NID). dob is "YYYY-MM-DD".
 * 409 NID_TAKEN · 409 CONFLICT (already submitted) · 429 RATE_LIMITED.
 */
export async function submitKyc(input: { fullName: string; email?: string; nid: string; dob: string; consent: true }): Promise<Me> {
  return apiFetch<Me>("/api/me/kyc", { method: "POST", json: input });
}

/** PATCH /api/me { fullName, email? } → the updated profile. email "" clears it. 429 RATE_LIMITED. */
export async function updateMe(patch: { fullName: string; email?: string }): Promise<Me> {
  return apiFetch<Me>("/api/me", { method: "PATCH", json: patch });
}

/* ---------------- Prescriptions ---------------- */

/** Paid treatment, a snapshot of the KB at the time of sale. Only ever comes from the API. */
export type Treatment = {
  activeIngredient: Tx;
  dose: Tx;
  timing: Tx;
  phiDays: number;
  safety: Tx;
  care: Tx[];
  /** The agronomist who approved this KB version. Missing = demo data. */
  approvedBy?: string;
};

export type PrescriptionDetail = Prescription & { treatment: Treatment; diseaseName: Tx };

/** GET /api/prescriptions → the signed-in farmer's prescriptions, newest first. 401 when not verified. */
export async function getMyPrescriptions(): Promise<Prescription[]> {
  return apiFetch<Prescription[]>("/api/prescriptions", { cache: "no-store" });
}

/**
 * GET /api/prescriptions/{ref} → the prescription with its treatment, or null when it doesn't exist.
 * Throws ApiError 403 when this phone's number (or dealer) isn't the owner.
 */
export async function getPrescription(ref: string): Promise<PrescriptionDetail | null> {
  try {
    return await apiFetch<PrescriptionDetail>(`/api/prescriptions/${encodeURIComponent(ref)}`, { cache: "no-store" });
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || (e.status === 400 && e.code === "VALIDATION_ERROR"))) return null;
    throw e;
  }
}

/** POST /api/prescriptions/{ref}/resend → free SMS again (max 3 per day per ref; 429 RATE_LIMITED). */
export async function resendPrescription(ref: string): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>(`/api/prescriptions/${encodeURIComponent(ref)}/resend`, { method: "POST" });
}

/* ---------------- Disease alerts (Subscription API) ---------------- */

/** POST /api/subscribe { crops, upazila, msisdn } → { requestId } (OTP sent). 429 RATE_LIMITED. */
export async function subscribe(crops: CropId[], upazila: string, msisdn: string): Promise<{ requestId: string }> {
  return apiFetch<{ requestId: string }>("/api/subscribe", { method: "POST", json: { crops, upazila, msisdn } });
}

/**
 * POST /api/subscribe/verify { requestId, code } → Subscription, plus the farmer cookie.
 * Throws ApiError: 400 WRONG_CODE { attemptsLeft } · 410 EXPIRED · 423 LOCKED.
 */
export async function verifySubscription(requestId: string, code: string): Promise<Subscription> {
  return apiFetch<Subscription>("/api/subscribe/verify", { method: "POST", json: { requestId, code } });
}

/** POST /api/unsubscribe → { ok: true } for the signed-in farmer's number (401 when not verified). */
export async function unsubscribe(): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>("/api/unsubscribe", { method: "POST" });
}

/* ---------------- USSD simulator (mock Applink only) ---------------- */

export type UssdLogRow = {
  at: string;
  api: "caas" | "sms" | "ussd" | "otp" | "sub";
  direction: "out" | "in";
  path: string;
  statusCode?: string;
  ms?: number;
};

/** POST /api/ussd/simulate { sessionId, input } → the next screen and the Applink calls it made. 404 outside mock mode. */
export async function simulateUssd(sessionId: string, input: string): Promise<{ text: string; end: boolean; log: UssdLogRow[] }> {
  return apiFetch<{ text: string; end: boolean; log: UssdLogRow[] }>("/api/ussd/simulate", { method: "POST", json: { sessionId, input }, timeoutMs: 30_000 });
}

/* ---------------- Dealer ---------------- */

/**
 * POST /api/dealer/onboard → DealerSession (status "pending"), plus the 30-day dealer cookie.
 * Throws ApiError: 403 (paused) · 409 ACCOUNT_EXISTS · 429 RATE_LIMITED.
 */
export const dealerSignUp = (input: { shopName: string; upazila: string; msisdn: string; pin: string }) =>
  apiFetch<DealerSession>("/api/dealer/onboard", { method: "POST", json: input });

/** POST /api/dealer/signin → the same. Throws ApiError: 401 WRONG_PIN { attemptsLeft } · 403 (paused) · 404 NO_ACCOUNT · 429. */
export const dealerSignIn = (msisdn: string, pin: string) => apiFetch<DealerSession>("/api/dealer/signin", { method: "POST", json: { msisdn, pin } });

/** POST /api/dealer/pin-reset: code from an admin + new PIN → signed in. Throws ApiError: 401 WRONG_PIN · 403 (paused) · 404 (no open reset) · 429. */
export const dealerResetPin = (msisdn: string, code: string, pin: string) =>
  apiFetch<DealerSession>("/api/dealer/pin-reset", { method: "POST", json: { msisdn, code, pin } });

export type DealerStats = {
  todayCommission: number;
  todaySales: number;
  monthCommission: number;
  monthSales: number;
  monthDiagnoses: number;
  lastPayout: { month: string; amount: number; paidOn: string } | null;
  /** paid prescriptions per day, last 14 days, oldest first */
  daily: number[];
};

/** GET /api/dealer/stats (dealer session). */
export async function getDealerStats(): Promise<DealerStats> {
  return apiFetch<DealerStats>("/api/dealer/stats", { cache: "no-store" });
}

export type DealerSalesFilter = "all" | "paid" | "issues";

/** GET /api/dealer/sales?filter=… → newest first (max 100). Failed sales carry the payment id as `ref`. */
export async function getDealerSales(filter: DealerSalesFilter = "all"): Promise<DealerSale[]> {
  return apiFetch<DealerSale[]>(`/api/dealer/sales?filter=${filter}`, { cache: "no-store" });
}

/* ---------------- Admin console (/api/admin/*) ---------------- */

const q = (params: Record<string, string | number | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") s.set(k, String(v));
  const str = s.toString();
  return str ? `?${str}` : "";
};
const get = <T,>(path: string) => apiFetch<T>(path, { cache: "no-store" });
const post = <T,>(path: string, json?: unknown) => apiFetch<T>(path, { method: "POST", ...(json !== undefined ? { json } : {}) });

/** POST /api/admin/login → { challengeId }. 401 wrong email/password, 429 RATE_LIMITED. */
export const adminLogin = (email: string, password: string) => post<{ challengeId: string }>("/api/admin/login", { email, password });
/** POST /api/admin/login/totp → AdminSession + kk_a. 400 WRONG_CODE { attemptsLeft } · 410 EXPIRED · 423 LOCKED. */
export const adminLoginTotp = (challengeId: string, code: string) => post<AdminSession>("/api/admin/login/totp", { challengeId, code });
export const getAdminCounts = () => get<{ openReviews: number }>("/api/admin/counts");
export const getAdminKpis = (days = 14) => get<AdminKpis>(`/api/admin/kpis${q({ days })}`);
/** Newest first, max 100; `after` returns only newer rows (for polling). */
export const getLiveLog = (api: LogFilter, after?: string) => get<LogEntry[]>(`/api/admin/live-log${q({ api, after })}`);

export const getReviews = (status: "open" | "done") => get<ReviewItem[]>(`/api/admin/review${q({ status })}`);
/** null when the review doesn't exist. */
export async function getReview(id: string): Promise<ReviewDetail | null> {
  try {
    return await get<ReviewDetail>(`/api/admin/review/${encodeURIComponent(id)}`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || (e.status === 400 && e.code === "VALIDATION_ERROR"))) return null;
    throw e;
  }
}
export const decideReview = (id: string, body: { verdict: string; reply?: string; useForTraining: boolean; sendSms?: boolean }) =>
  post<ReviewDetail>(`/api/admin/review/${encodeURIComponent(id)}`, body);

export const getAdminPayments = (filter: PaymentsFilter) => get<LedgerRow[]>(`/api/admin/payments${q({ filter })}`);
export const refundPayment = (id: string, note?: string) => post<LedgerRow>(`/api/admin/payments/${encodeURIComponent(id)}/refund`, note ? { note } : {});
export const failPayment = (id: string, note?: string) => post<LedgerRow>(`/api/admin/payments/${encodeURIComponent(id)}/fail`, note ? { note } : {});
export const PAYMENTS_CSV_URL = "/api/admin/payments.csv";

export const getAdminAlerts = () => get<AlertItem[]>("/api/admin/alerts");
export const createAlert = (body: { crop: CropId; diseaseCode: string; upazilas: string[]; message: Tx }) => post<AlertItem>("/api/admin/alerts", body);
/** Approve (SUG-<code> adopts a computed suggestion) → scheduled for the next 07:00. */
export const approveAlert = (id: string) => post<AlertItem>(`/api/admin/alerts/${encodeURIComponent(id)}/approve`);
/** DELETE a stored alert (AL-…); not for sent alerts. */
export const deleteAlert = (id: string) => apiFetch<{ ok: true }>(`/api/admin/alerts/${encodeURIComponent(id)}`, { method: "DELETE" });

export const getHeatmap = (crop?: CropId) => get<Heatmap>(`/api/admin/heatmap${q({ crop })}`);

export const getKbList = () => get<KbListRow[]>("/api/admin/kb");
/** null when the disease code doesn't exist. */
export async function getKb(code: string): Promise<KbDetail | null> {
  try {
    return await get<KbDetail>(`/api/admin/kb/${encodeURIComponent(code)}`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || (e.status === 400 && e.code === "VALIDATION_ERROR"))) return null;
    throw e;
  }
}
export const saveKbDraft = (code: string, patch: KbPatch) => apiFetch<KbDetail>(`/api/admin/kb/${encodeURIComponent(code)}`, { method: "PUT", json: patch });
export const transitionKb = (code: string, to: "draft" | "review" | "approved" | "published", note?: string) =>
  post<KbDetail>(`/api/admin/kb/${encodeURIComponent(code)}/transition`, { to, ...(note ? { note } : {}) });

/* Knowledge sources the AI assistant reads (files, texts, images). */
export const getKbSources = () => get<KbSourceRow[]>("/api/admin/kb/sources");
export const getKbSource = (id: string) => get<KbSourceDetail>(`/api/admin/kb/sources/${encodeURIComponent(id)}`);
export function addKbSource(input: { title: string; crop: CropId | null; file?: File; text?: string }) {
  const body = new FormData();
  body.set("title", input.title);
  body.set("crop", input.crop ?? "");
  if (input.file) body.set("file", input.file);
  else body.set("text", input.text ?? "");
  return apiFetch<KbSourceRow>("/api/admin/kb/sources", { method: "POST", body, timeoutMs: 120_000 });
}
export const updateKbSource = (id: string, patch: { title?: string; crop?: CropId | null; enabled?: boolean; text?: string }) =>
  apiFetch<KbSourceRow>(`/api/admin/kb/sources/${encodeURIComponent(id)}`, { method: "PATCH", json: patch });
export const reprocessKbSource = (id: string) => post<KbSourceRow>(`/api/admin/kb/sources/${encodeURIComponent(id)}/reprocess`);
export const deleteKbSource = (id: string) => apiFetch<{ ok: true }>(`/api/admin/kb/sources/${encodeURIComponent(id)}`, { method: "DELETE" });
export const kbSourceFileUrl = (id: string) => `/api/admin/kb/sources/${encodeURIComponent(id)}/file`;

/** POST /api/chat. 401 = signed out, 429 RATE_LIMITED, 503 GEMINI_BUSY. */
/** `voice`: a short answer that reads well out loud (the voice agent). */
export const sendChat = (messages: ChatTurn[], opts: { voice?: boolean } = {}) =>
  apiFetch<ChatReply>("/api/chat", { method: "POST", json: { messages, ...opts }, timeoutMs: 60_000 });

/* Packages (farmer page /packages, written by admins). */
export const getPackages = () => get<PackageRow[]>("/api/packages");
export const getAdminPackages = () => get<PackageRow[]>("/api/admin/packages");
export const addPackage = (p: PackageInput) => post<PackageRow>("/api/admin/packages", p);
export const updatePackage = (id: string, p: PackageInput) => apiFetch<PackageRow>(`/api/admin/packages/${encodeURIComponent(id)}`, { method: "PUT", json: p });
export const deletePackage = (id: string) => apiFetch<{ ok: true }>(`/api/admin/packages/${encodeURIComponent(id)}`, { method: "DELETE" });

export const getModelInfo = () => get<ModelInfo>("/api/admin/model");

export const getAdminDealers = () => get<DealerRow[]>("/api/admin/dealers");
export const setDealerStatus = (id: string, status: DealerRow["status"]) =>
  post<{ id: string; status: DealerRow["status"]; smsSent?: boolean }>(`/api/admin/dealers/${encodeURIComponent(id)}/status`, { status });
export const resetDealerPin = (id: string) => post<DealerPinReset>(`/api/admin/dealers/${encodeURIComponent(id)}/pin-reset`, {});
export const DEALERS_CSV_URL = "/api/admin/dealers.csv";

export const getSubscribers = () => get<SubRow[]>("/api/admin/subscribers");
export const reconcileSubscribers = () =>
  apiFetch<ReconcileResult>("/api/admin/subscribers/reconcile", { method: "POST", timeoutMs: 70_000 });

export const getTeam = () => get<TeamRow[]>("/api/admin/team");
export const addTeamMember = (body: { email: string; name: string; role: AdminRole; password?: string }) => post<TeamAdded>("/api/admin/team", body);

export const getAdminSettings = () => get<AdminSettings>("/api/admin/settings");
export const saveAdminSettings = (patch: Partial<AdminSettings>) => apiFetch<AdminSettings>("/api/admin/settings", { method: "PUT", json: patch });
