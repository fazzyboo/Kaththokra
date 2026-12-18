import { z } from "zod";
import { callbackRoute } from "@/server/http/callbacks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const str = z.union([z.string(), z.number()]).transform(String);
const Body = z
  .object({
    externalTrxId: z.string().min(1).max(100),
    statusCode: z.string().min(1).max(20),
    internalTrxId: str.optional().default(""),
    referenceId: str.optional().default(""),
    paidAmount: str.optional().default(""),
    TotalAmount: str.optional().default(""),
    balanceDue: str.optional().default(""),
    statusDetail: z.string().max(500).optional(),
    currency: z.string().max(10).optional(),
    timeStamp: str.optional(),
  })
  .passthrough();

/** Applink charging notification → settle the payment (in after()). balanceDue > 0 or P1003 = partial, never fulfilled. */
export const POST = callbackRoute("caas", {
  schema: Body,
  // Applink key is externalTrxId + statusCode; balanceDue added so a later full payment isn't
  // dropped as a duplicate of an earlier partial notification with the same statusCode.
  dedupeKey: (b) => `${b.externalTrxId}:${b.statusCode}:${b.balanceDue}`,
  payload: (b) => ({
    externalTrxId: b.externalTrxId,
    internalTrxId: b.internalTrxId,
    referenceId: b.referenceId,
    paidAmount: b.paidAmount,
    TotalAmount: b.TotalAmount,
    balanceDue: b.balanceDue,
    statusCode: b.statusCode,
    ...(b.statusDetail ? { statusDetail: b.statusDetail } : {}),
    ...(b.currency ? { currency: b.currency } : {}),
    ...(b.timeStamp ? { timeStamp: b.timeStamp } : {}),
  }),
  statusOf: (b) => b.statusCode,
});
