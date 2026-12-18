import { after } from "next/server";
import { z } from "zod";
import { acceptCallback, applinkAck } from "@/server/http/callbacks";
import { wrap } from "@/server/http/handler";
import { log } from "@/server/lib/log";
import { handleUssdCallback } from "@/server/services/ussd";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const str = z.union([z.string(), z.number()]).transform(String);
const Body = z
  .object({
    sessionId: str,
    ussdOperation: z.string().min(1).max(20),
    sourceAddress: z.string().min(1).max(64),
    message: z.string().max(200).default(""),
    requestId: str.optional().default(""),
    applicationId: z.string().max(100).optional(),
  })
  .passthrough();

/**
 * Applink USSD mo-init / mo-cont. Acknowledges S1000 at once; the screen goes out as a
 * separate /ussd/send in after() (the ack is not the reply). Deduped on sessionId:requestId.
 */
export const POST = wrap<{ token: string }>(async (req, { params }) => {
  const accepted = await acceptCallback(req, params.token, "ussd", Body);
  if (accepted.ok) {
    const body = accepted.body;
    after(() => handleUssdCallback(body).catch((err) => log.error("ussd.callback_failed", { err })));
  }
  return applinkAck();
});
