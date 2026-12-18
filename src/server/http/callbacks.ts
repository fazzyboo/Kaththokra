import "server-only";
import { timingSafeEqual } from "node:crypto";
import { after, NextResponse } from "next/server";
import type { ZodType } from "zod";
import type { CallbackType } from "../db/types";
import { callbackToken, getEnv } from "../env";
import { log } from "../lib/log";
import { logInboundCallback, processCallback, receiveCallback } from "../services/inbox";
import { wrap } from "./handler";

/*
  Applink callbacks: /api/callbacks/<type>/<CALLBACK_TOKEN>. The token is the only
  authentication Applink gives us, so compare it in constant time and never log it.

  Applink contract (docs/APPLINK_CONTRACTS.md §Callbacks): every callback is answered
  HTTP 200 { statusCode: "S1000", statusDetail: "Success" }, including payloads we reject
  (bad token, bad JSON, schema failure, wrong applicationId, bad password). A 4xx/5xx only
  makes the platform redeliver the same bad payload. Rejected payloads are logged (redacted)
  and dropped. The one exception is our own outage (DB down): that still throws → 5xx, so
  the platform may redeliver once we are back.

  callbackRoute(): token check → parse → applicationId check → applinkLog "in" → inbox → S1000
  → process in after().
*/

export function callbackTokenOk(token: string | undefined): boolean {
  const expected = Buffer.from(callbackToken());
  const got = Buffer.from(token ?? "");
  return got.length === expected.length && timingSafeEqual(got, expected);
}

/** The answer Applink expects from every callback. */
export const applinkAck = () => NextResponse.json({ statusCode: "S1000", statusDetail: "Success" });

/** Our provisioned application ids (farmer + optional dealer). Empty in mock mode without credentials. */
function ourAppIds(): string[] {
  const env = getEnv();
  return [env.APPLINK_APP_ID, env.APPLINK_DEALER_APP_ID].filter((v): v is string => !!v);
}

/** true when the payload carries no applicationId, or carries one of ours. */
export function applicationIdOk(applicationId: unknown): boolean {
  if (applicationId === undefined) return true;
  const ours = ourAppIds();
  if (ours.length === 0) return getEnv().APPLINK_MODE === "mock";
  return typeof applicationId === "string" && ours.includes(applicationId);
}

/** Field names only: a rejected body may hold user text (MO SMS) or the password. */
const keysOf = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.keys(v).slice(0, 20) : typeof v);

export type Accepted<T> = { ok: true; body: T } | { ok: false };

/**
 * Token, JSON, schema and applicationId checks shared by every callback route.
 * Never throws for a bad payload: { ok: false } means "acknowledge and drop".
 */
export async function acceptCallback<T>(
  req: Request,
  token: string | undefined,
  type: CallbackType,
  schema: ZodType<T>,
  extra?: (body: T) => boolean,
): Promise<Accepted<T>> {
  if (!callbackTokenOk(token)) {
    log.warn("callback.bad_token", { type });
    return { ok: false };
  }
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    log.warn("callback.bad_json", { type });
    return { ok: false };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    log.warn("callback.bad_schema", { type, issue: issue ? `${issue.path.join(".")}: ${issue.message}` : "invalid", fields: keysOf(raw) });
    return { ok: false };
  }
  const appId = (raw as { applicationId?: unknown } | null)?.applicationId;
  if (!applicationIdOk(appId)) {
    log.warn("callback.wrong_application", { type });
    return { ok: false };
  }
  if (extra && !extra(parsed.data)) {
    log.warn("callback.unauthorized_body", { type, fields: keysOf(raw) });
    return { ok: false };
  }
  return { ok: true, body: parsed.data };
}

export type CallbackSpec<T> = {
  schema: ZodType<T>;
  dedupeKey: (body: T) => string;
  /** Fields processing needs; stored unredacted in callbackInbox.payload. */
  payload: (body: T) => Record<string, unknown>;
  statusOf?: (body: T) => string | undefined;
  addressOf?: (body: T) => string | undefined;
  /** Extra check on the body (e.g. the subscription notification's password). false → ack + drop. */
  authorize?: (body: T) => boolean;
};

export function callbackRoute<T>(type: CallbackType, spec: CallbackSpec<T>) {
  return wrap<{ token: string }>(async (req, { params }) => {
    const started = Date.now();
    const accepted = await acceptCallback(req, params.token, type, spec.schema, spec.authorize);
    if (!accepted.ok) return applinkAck();
    const body = accepted.body;

    const { duplicate, row } = await receiveCallback(type, spec.dedupeKey(body), body, spec.payload(body));

    await logInboundCallback(type, { statusCode: spec.statusOf?.(body), address: spec.addressOf?.(body), ms: Date.now() - started });

    if (!duplicate && row) after(() => processCallback(row).then(() => undefined));
    return applinkAck();
  });
}
