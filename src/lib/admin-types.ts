/*
  Admin console types and labels shared by the pages and the API (src/server/services/admin-*.ts).
  Response shapes of the /api/admin/* endpoints (BACKEND_PLAN.md §6).
*/
import type { DiagnosisView } from "./api";
import type { Tx } from "./i18n";
import type { AdminSession } from "./session";
import type { CropId, Disease, KbStatus, PaymentStatus } from "./types";

export type AdminRole = AdminSession["role"];

/* ---------------- Role access (mirrors src/server/auth/roles.ts) ---------------- */

/** Which roles may open each console section. Missing = any signed-in admin. */
export const ROLE_ACCESS: Record<string, AdminRole[]> = {
  "/admin/live-log": ["admin", "analyst"],
  "/admin/review": ["admin", "agronomist"],
  "/admin/payments": ["admin"],
  "/admin/alerts": ["admin", "agronomist"],
  "/admin/kb": ["admin", "agronomist"],
  "/admin/dealers": ["admin", "dealer_manager"],
  "/admin/subscribers": ["admin"],
  "/admin/packages": ["admin"],
  "/admin/team": ["admin"],
  "/admin/settings": ["admin"],
};

/** Can this role open the section that `path` belongs to? */
export function canAccess(role: AdminRole | undefined, path: string): boolean {
  if (!role) return false;
  const key = Object.keys(ROLE_ACCESS).find((k) => path === k || path.startsWith(`${k}/`));
  return !key || ROLE_ACCESS[key].includes(role);
}

/* ---------------- Dashboard ---------------- */

export type AdminDaily = {
  confident: number[];
  uncertain: number[];
  unlockTaps: number[];
  paid: number[];
  delivered: number[];
  web: number[];
  ussd: number[];
  dealer: number[];
};

export type AdminKpis = {
  days: number;
  /** Dhaka dates (YYYY-MM-DD), oldest first */
  labels: string[];
  daily: AdminDaily;
  subscribers: { total: number; newThisWeek: number; churnThisWeek: number; priceMonthly: number };
  revenueShare: number;
  kpis: {
    diagnoses: number;
    confident: number;
    uncertain: number;
    confidentShare: number;
    unlockConversion: number;
    chargeSuccess: number;
    dlrRate: number;
    paid: number;
    grossRx: number;
    grossSub: number;
    gross: number;
    ourShare: number;
    channels: { web: number; ussd: number; dealer: number };
  };
};

/* ---------------- Live Applink log (ADM-2) ---------------- */

export type LogEntry = {
  id: string;
  at: string;
  dir: "out" | "in";
  api: string;
  msisdn: string;
  status: string;
  ms?: number;
  note?: string;
};

export type LogFilter = "all" | "caas" | "sms" | "ussd" | "sub";

/* ---------------- Payments ---------------- */

export type LedgerRow = {
  id: string;
  externalTrxId: string;
  correlator: string;
  msisdn: string;
  amount: number;
  status: PaymentStatus;
  channel: "web" | "ussd" | "dealer";
  dealer?: string;
  createdAt: string;
  code?: string;
  ref?: string;
};

export type PaymentsFilter = "all" | "attention" | "settled" | "failed";

/* ---------------- Review queue (ADM-4) ---------------- */

export type ReviewItem = {
  id: string;
  kind: "uncertain" | "dispute";
  crop: CropId;
  upazila: string;
  at: string;
  top3: { code: string; p: number }[];
  note?: string;
  answers?: string[];
  status: "open" | "done";
  verdict?: string;
};

export type ReviewDetail = {
  item: ReviewItem;
  diagnosis: DiagnosisView | null;
  /** data URL, when the photo is still kept */
  image: string | null;
  /** masked number */
  farmer: string;
  reply?: string;
  useForTraining: boolean;
  reviewedBy?: string;
};

/* ---------------- Outbreak heatmap (ADM-5) ---------------- */

export type Heatmap = {
  diseases: string[];
  upazilas: string[];
  /** rows = diseases, cols = upazilas; null when under the threshold (hidden) */
  cells: (number | null)[][];
  days: number;
  threshold: number;
};

/* ---------------- Alerts (SUB-7, SUB-8) ---------------- */

export type AlertItem = {
  id: string;
  crop: CropId;
  diseaseCode: string;
  upazilas: string[];
  message: Tx;
  status: "suggested" | "approved" | "sent" | "scheduled";
  recipients: number;
  at: string;
  trigger?: string;
  delivered?: number;
};

/* ---------------- Knowledge base (ADM-3) ---------------- */

export type KbListRow = Disease & { publishedVersion: number; hasDraft: boolean; updatedAt: string };

export type KbHistoryRow = { kbVersion: number; kbStatus: KbStatus; by: string; at: string; note?: string };

export type KbDetail = { published: Disease; draft: Disease | null; history: KbHistoryRow[] };

/** Fields PUT /api/admin/kb/{code} accepts (edits the draft). */
export type KbPatch = Partial<
  Pick<Disease, "name" | "banglish" | "symptoms" | "cause" | "care" | "activeIngredient" | "dose" | "timing" | "phiDays" | "safety">
>;

export const KB_STATUS_ORDER: KbStatus[] = ["draft", "review", "approved", "published", "retired"];

export const KB_LABEL: Record<KbStatus, { bn: string; en: string }> = {
  draft: { bn: "খসড়া", en: "Draft" },
  review: { bn: "রিভিউতে", en: "In review" },
  approved: { bn: "অনুমোদিত", en: "Approved" },
  published: { bn: "প্রকাশিত", en: "Published" },
  retired: { bn: "বাতিল", en: "Retired" },
};

/* ---------------- AI model ---------------- */

export type EvalRun = {
  model: string;
  promptVersion: string;
  n: number;
  accuracy: number;
  perClass: { code: string; n: number; precision: number; recall: number }[];
  coverage?: number;
  accAtGate?: number;
  gate?: number;
  retake?: number;
  at: string;
};

export type ModelInfo = {
  mode: "live" | "mock";
  live: string;
  fallback: string | null;
  promptVersion: number;
  gate: number;
  lastEval: EvalRun | null;
};

/* ---------------- Dealers, subscribers ---------------- */

export type DealerRow = {
  id: string;
  shop: string;
  upazila: string;
  /** Masked, except while pending: the admin calls the shop before approving it. */
  msisdn: string;
  status: "pending" | "active" | "paused" | "flagged";
  monthSales: number;
  monthCommission: number;
  diagnoses: number;
  topFiveShare: number; // share of charges going to the same 5 numbers (DLR-5)
  joined: string;
};

/** Shown once to the admin who started the reset. */
export type DealerPinReset = { code: string; msisdn: string; smsSent: boolean };

export type SubRow = {
  msisdn: string;
  crops: CropId[];
  upazila: string;
  status: "REGISTERED" | "UNREGISTERED" | "PENDING_OTP" | "REQUESTED";
  source: "web" | "ussd" | "sms";
  lastCharge?: string;
  reconciled: boolean;
};

export type ReconcileResult = { checked: number; changed: number; failed: number };

/* ---------------- Team, settings ---------------- */

export type TeamRow = { name: string; email: string; role: AdminRole; totp: boolean; last: string | null };

/** POST /api/admin/team result: otpauthUrl and tempPassword are shown once and never again. */
export type TeamAdded = { email: string; name: string; role: AdminRole; otpauthUrl: string; tempPassword?: string };

export type AdminSettings = {
  priceRx: number;
  priceSubMonthly: number;
  confidenceGate: number;
  abTest: boolean;
  revenueShare: number;
  ussdCode: string;
  helpline: string;
};
