import "server-only";
import type { SubRow } from "@/lib/admin-data";
import { applink } from "../applink/client";
import { bodies } from "../applink/bodies";
import { ApplinkError } from "../applink/errors";
import type { ChargingInfoEntry } from "../applink/types";
import type { AdminAuth } from "../auth/session";
import { cols } from "../db/collections";
import type { SubscriptionDoc } from "../db/types";
import { log } from "../lib/log";
import { fromApplink, maskMsisdn } from "../lib/msisdn";
import { audit } from "./audit";
import { mirrorStatus } from "./subscription";

/*
  Subscription mirror for admins (SubRow) and reconcile against Applink
  (getSubscriberChargingInfo, batches of 10). Also used by the daily reconcile job (B11).
*/

const RECONCILED_WITHIN_MS = 36 * 60 * 60 * 1000; // a daily job + slack

function toSubRow(s: SubscriptionDoc, now: number): SubRow {
  return {
    msisdn: maskMsisdn(s._id),
    crops: s.crops,
    upazila: s.upazila,
    status: s.status,
    source: s.source === "ussd" ? "ussd" : s.source === "sms" ? "sms" : "web",
    ...(s.lastChargedAt ? { lastCharge: s.lastChargedAt } : {}),
    reconciled: !!s.lastReconciledAt && now - s.lastReconciledAt.getTime() < RECONCILED_WITHIN_MS,
  };
}

export async function listSubscribers(): Promise<SubRow[]> {
  const { subscriptions } = await cols();
  const rows = await subscriptions.find().sort({ updatedAt: -1, since: -1 }).limit(500).toArray();
  const now = Date.now();
  return rows.map((s) => toSubRow(s, now));
}

export type ReconcileResult = { checked: number; changed: number; failed: number };

/** Numbers reconcile looks at; with staleBefore, only those not reconciled since then (the daily job). */
export function reconcileFilter(staleBefore?: Date) {
  return {
    status: { $in: ["REGISTERED", "PENDING_OTP"] as SubscriptionDoc["status"][] },
    ...(staleBefore ? { $or: [{ lastReconciledAt: { $exists: false } }, { lastReconciledAt: { $lt: staleBefore } }] } : {}),
  };
}

/**
 * Ask Applink for each REGISTERED / PENDING_OTP number (oldest reconcile first), 10 at a time.
 * UNREGISTERED numbers are left alone: we never re-subscribe someone from a mirror check.
 */
export async function reconcileSubscribers(limit = 500, actor?: AdminAuth, opts: { staleBefore?: Date } = {}): Promise<ReconcileResult> {
  const { subscriptions } = await cols();
  const subs = await subscriptions
    .find(reconcileFilter(opts.staleBefore))
    .sort({ lastReconciledAt: 1 })
    .limit(limit)
    .toArray();

  const result: ReconcileResult = { checked: 0, changed: 0, failed: 0 };
  for (let i = 0; i < subs.length; i += 10) {
    const batch = subs.slice(i, i + 10);
    // One call per batch: subscriberIds is an array of up to 10 numbers; each answer is a
    // destinationResponses entry with its own statusCode.
    let entries: ChargingInfoEntry[];
    try {
      const res = await applink("subscription/getSubscriberChargingInfo", bodies.chargingInfo(batch.map((s) => s._id)));
      entries = Array.isArray(res.destinationResponses) ? res.destinationResponses : [];
    } catch (err) {
      result.failed += batch.length;
      log.warn("subscription.reconcile_failed", { count: batch.length, errorCode: err instanceof ApplinkError ? err.code : "INTERNAL" });
      continue;
    }
    const byMsisdn = new Map(entries.map((e) => [fromApplink(String(e.subscriberId ?? "")), e]));
    for (const s of batch) {
      const e = byMsisdn.get(s._id);
      if (!e || e.statusCode !== "S1000") {
        result.failed++;
        log.warn("subscription.reconcile_failed", { msisdn: maskMsisdn(s._id), errorCode: e?.statusCode ?? "MISSING_ENTRY" });
        continue;
      }
      const status = e.subscriptionStatus ? mirrorStatus(e.subscriptionStatus) : s.status;
      const now = new Date();
      await subscriptions.updateOne(
        { _id: s._id },
        {
          $set: {
            status,
            lastReconciledAt: now,
            ...(e.lastChargedDate ? { lastChargedAt: e.lastChargedDate } : {}),
            ...(status !== s.status ? { updatedAt: now } : {}),
          },
        },
      );
      result.checked++;
      if (status !== s.status) result.changed++;
    }
  }
  if (actor) await audit(actor.admin._id, "subscribers.reconcile", "subscription", "*", { ...result });
  log.info("subscription.reconciled", { ...result });
  return result;
}

