# Applink API contracts

Request and response shapes the backend relies on. `src/server/applink/client.ts` is the only caller. It adds `applicationId` and `password` to every outbound body and sends through Fixie (see BACKEND_PLAN.md §7).

**Source.** Checked on 2026-11-28 against the Applink skill (`hSenidMobileCPaaS/Applink-as-a-Skill`, commit `3f3a672`), which is built from the official docs at <https://dev.applink.com.bd/API_Documentation/docs/hSenidMobile_tap_api.html>. Every outbound body in `src/server/applink/bodies.ts` is validated by `npm run contract-test` against the skill's reference mock (see "Testing" below). Before go-live, confirm anything billing-critical with Applink support.

## Conventions

- Every call is `POST`, `Content-Type: application/json;charset=utf-8`.
- Credentials (`applicationId`, `password`) go in the JSON body. There are no headers, tokens or signatures.
- Base URL: `APPLINK_BASE_URL` (default `https://api.applink.com.bd`).
- Subscriber addresses are `tel:8801XXXXXXXXX`, built only by `toApplink()` in `src/server/lib/msisdn.ts`. Treat them as opaque: they may be masked.
- **Every request value is a JSON string.** This covers `amount`, `action`, `version`, `otp`, `sessionId` and all identifiers. `destinationAddresses` and `subscriberIds` are arrays of strings. Omit an optional field; never send it as `null` or `""`.
- **Field names are case-sensitive and differ by endpoint on purpose:** `Currency` (CaaS debit) vs `currency` (balance query, charging notification); `destinationAddresses` (SMS, array) vs `destinationAddress` (USSD, string); `subscriberIds` (charging info, array) vs `subscriberId` (everything else); `sourceAddress` for the subscriber on CaaS OTP verify.
- `version` belongs to SMS send and USSD send only.
- **Responses:** HTTP 200 is used for failures too. Decide the outcome from `statusCode` alone. On a failure, only `statusCode` and `statusDetail` are guaranteed. Read every other field with a default. Numbers (`baseSize`, amounts) may arrive as strings or as bare numbers.

## CaaS (charging)

### Direct debit (OTP generation)
`POST /caas/direct/debit`
```json
{ "applicationId": "…", "password": "…", "externalTrxId": "…", "amount": "5.00", "paymentInstrumentName": "Mobile Account", "subscriberId": "tel:880…", "Currency": "BDT" }
```
→
```json
{ "statusCode": "P1003", "statusDetail": "…", "requestCorrelator": "…", "internalTrxId": "…", "externalTrxId": "…", "timeStamp": "…" }
```
`P1003` (and `S1000`, if it ever arrives here) means **the OTP was sent; nothing has been charged.** `requestCorrelator` is persisted on the payment. It is the `referenceNo` for step two and cannot be recovered. A response without it is treated as `BAD_RESPONSE`. A debit is never retried. `externalTrxId` is generated once, before the call.

### OTP verify (charge confirmation)
`POST /caas/otp/verify`
```json
{ "applicationId": "…", "password": "…", "referenceNo": "<requestCorrelator>", "otp": "…", "sourceAddress": "tel:880…" }
```
→ `{ "statusCode": "S1000", "statusDetail": "…" }`

Money settles **only** on the charging notification, never on this response. On `S1000` the payment becomes `VERIFYING`.

| Code | Our handling |
|---|---|
| `E1850` | Wrong code → 400 `WRONG_CODE { attemptsLeft }` (3 attempts) |
| `E1851`, `E1855` | OTP expired / bad reference → payment `EXPIRED`, 410 `EXPIRED` |
| `E1308`, `E1326` | Can't charge (balance) → payment `FAILED`, 402 with code `E1308` (the frontend handles `E1308`; the real code is kept in `failureCode`) |
| `E1337` | Duplicate request → `VERIFYING`. This is not proof of a charge; the notification decides |
| transport (`TIMEOUT`, `NETWORK`, …) | Unknown outcome → `VERIFYING`; wait for the notification |
| anything else | Not the farmer's fault: the attempt is given back, 502 |

### Charging notification (inbound)
Applink → `POST /api/callbacks/caas/<CALLBACK_TOKEN>`
```json
{ "timeStamp": "…", "version": "1.0", "externalTrxId": "…", "internalTrxId": "…", "referenceId": "…", "paidAmount": "5.00", "TotalAmount": "5.00", "balanceDue": "0", "currency": "BDT", "statusCode": "S1000", "statusDetail": "…" }
```
- `S1000` with `balanceDue` = 0 → settle: `PAID`, prescription, SMS. This happens once per payment, in a transaction.
- **Partial payment:** `P1003`, or `S1000` with `balanceDue` > 0. The prescription is **never** unlocked. The payment stays as it is, with `failureCode: "PARTIAL:<code>"` and `paidAmount`, and the expire-payments job flags it for admin follow-up.
- Any `E…` → `FAILED`, unless the payment is already paid.
- Dedupe key: `externalTrxId:statusCode:balanceDue`. Applink's published key is `externalTrxId + statusCode`. `balanceDue` is added so that a full payment arriving after a partial one with the same `statusCode` is not dropped as a duplicate.
- The payload carries no `applicationId`. It is matched against our own `externalTrxId`; an unknown one is logged and dropped.

## Subscriber OTP (number verification)

### Request
`POST /otp/request` `{ "subscriberId": "tel:880…", "applicationMetaData": { "client": "WEBAPP" } }` → `{ "statusCode": "S1000", "referenceNo": "…" }`

`applicationHash` is optional. `applicationMetaData` is optional `{ client, device?, os?, appCode? }`. `referenceNo` is stored server-side only; the client gets our own `requestId`.

### Verify
`POST /otp/verify` `{ "referenceNo": "…", "otp": "…" }` → `{ "statusCode": "S1000", "subscriptionStatus": "REGISTERED", "subscriberId": "…" }`

`E1850` → 400 `WRONG_CODE`. `E1851`/`E1855` → 410 `EXPIRED`. Other codes are surfaced, and the attempt is not counted.

## Subscription

`POST /subscription/send` `{ "subscriberId": "tel:880…", "action": "1" | "0" }` → `{ "statusCode": "S1000", "statusDetail": "…", "subscriptionStatus": "REGISTERED" }`

Decide success from `subscriptionStatus`, not from an error code. Applink publishes no "already registered" code. Its unregister sample returns `S1000` with `statusDetail: "not registered"`.

`POST /subscription/query-base` `{}` → `{ "statusCode": "S1000", "baseSize": "…" }`. `baseSize` is a string; a number is accepted too.

`POST /subscription/getSubscriberChargingInfo`. The request field is **`subscriberIds`**, an array of at most 10:
```json
{ "subscriberIds": ["tel:880…", "tel:880…"] }
```
→
```json
{ "statusCode": "S1000", "destinationResponses": [{ "subscriberId": "tel:880…", "subscriptionStatus": "REGISTERED", "lastChargedDate": "…", "lastChargedAmount": "30.00 BDT", "numberType": "postpaid", "statusCode": "S1000", "statusDetail": "…" }] }
```
Reconcile (`src/server/services/admin-subscribers.ts`) makes one call per batch of 10 and branches on each entry's own `statusCode`.

### Subscription notification (inbound)
Applink → `POST /api/callbacks/subscription/<CALLBACK_TOKEN>`
```json
{ "timeStamp": "…", "version": "1.0", "applicationId": "…", "password": "…", "subscriberId": "tel:880…", "frequency": "monthly", "status": "REGISTERED" }
```
- `password` must equal `APPLINK_PASSWORD`. The comparison is constant-time, over SHA-256 digests. If it differs, the notification is acknowledged and dropped.
- The password is never stored or logged. Rejected bodies are logged as field names only.
- `applicationId` must be ours.
- Dedupe key: `subscriberId` (hashed) `:status:timeStamp`.

## SMS

`POST /sms/send`
```json
{ "version": "1.0", "message": "…", "destinationAddresses": ["tel:880…"], "deliveryStatusRequest": "1" }
```
→ `{ "statusCode": "S1000", "requestId": "…", "destinationResponses": [{ "address": "…", "messageId": "…", "statusCode": "S1000", "statusDetail": "…" }] }`

Bangla is UCS-2: 70 characters per part. `E1334` means the message is too long.

### SMS-MO (inbound)
Applink → `POST /api/callbacks/sms-mo/<CALLBACK_TOKEN>`
`{ "version": "1.0", "applicationId": "…", "sourceAddress": "tel:880…", "message": "PD HELP", "requestId": "…", "encoding": "0" }`

Dedupe key: `requestId`. `applicationId` must be ours. A message over 1000 characters is acknowledged and dropped. MO text is never logged.

### SMS delivery report (inbound)
Applink → `POST /api/callbacks/sms-dlr/<CALLBACK_TOKEN>`
`{ "destinationAddress": "tel:880…", "timeStamp": "…", "requestId": "<requestId from /sms/send>", "deliveryStatus": "DELIVERED" }`

Dedupe key: `requestId:deliveryStatus`. Published statuses are `DELIVERED`, `EXPIRED`, `DELETED`, `UNDELIVERABLE`, `ACCEPTED`, `UNKNOWN` and `REJECTED`. The SMPP spelling `DELIVRD` is also accepted.
- `DELIVERED` / `DELIVRD` / `SUCCESS` / `S1000` → prescription `sms: DELIVERED`.
- Statuses containing `UNDELIV` / `FAIL` / `EXPIRED` / `REJECT` / `UNKNOWN` / `DELETED` → `UNDELIVERABLE`.
- Any other status is stored on `smsLog.dlrStatus` only.

## USSD

`POST /ussd/send`
```json
{ "version": "1.0", "sessionId": "<echoed from the callback>", "message": "…", "ussdOperation": "mt-cont" | "mt-fin", "destinationAddress": "<callback sourceAddress>" }
```
→ `{ "statusCode": "S1000", "requestId": "…", "timeStamp": "…" }`

`version` is required. `encoding: "440"` is optional and omitted.

### USSD MO (inbound)
Applink → `POST /api/callbacks/ussd/<CALLBACK_TOKEN>`
`{ "version": "1.0", "applicationId": "…", "sessionId": "…", "ussdOperation": "mo-init" | "mo-cont", "sourceAddress": "tel:880…", "vlrAddress": "…", "message": "1", "requestId": "…", "encoding": "440" }`

The route answers `S1000` **at once**. The screen goes out as a separate `POST /ussd/send` in `after()`; the acknowledgement is not the reply. Dedupe key: `sessionId:requestId`. Session state lives in MongoDB (`ussdSessions`, 120 s TTL), not in memory.

## Callbacks: the common contract

Every callback route answers **HTTP 200 `{ "statusCode": "S1000", "statusDetail": "Success" }`**. That includes payloads we reject: wrong token, malformed JSON, schema failure, wrong `applicationId`, or wrong subscription password. Those are logged without bodies and dropped. A 4xx/5xx only makes the platform redeliver the same bad payload.

The one exception is our own outage (MongoDB down). That still returns 5xx, so the platform may redeliver.

Work happens after the acknowledgement: the inbox row is written, then `processCallback` runs in `after()`. Rows without `processedAt` are retried by `/api/jobs/process-inbox`.

The URL token is compared in constant time. It is the only authentication Applink offers, because Applink signs nothing. Restrict the callback paths to Applink's egress IPs where the platform allows it (ask `support@applink.com.bd` for the list).

## Status codes

The 29 published codes plus `S1000` are the whole list (`STATUS_CLASS` in `src/server/applink/errors.ts`). Never add an invented "already registered" or "already paid" code.

| Class | Codes | Retry? |
|---|---|---|
| success | `S1000` | — |
| pending | `P1003` (debit only: OTP sent, nothing charged) | never re-send |
| configuration | `E1301 E1303 E1309 E1311 E1313 E1315 E1328 E1331` | never; fix the portal |
| client | `E1308 E1312 E1325 E1334 E1335 E1337 E1850 E1851 E1855 E1856` | never |
| user state | `E1317 E1326 E1342 E1343` | only after user action |
| transient | `E1318 E1319 E1341 E1601 E1602 E1603` | backoff (never for a debit) |

Most relevant to us:

| Code | Meaning |
|---|---|
| `E1303` | Source IP not provisioned: put both Fixie IPs in "Allowed Host Address(es)" |
| `E1313` | Authentication failed: wrong app id or password, or the app is inactive |
| `E1308` | Permanent charging error (often low balance) |
| `E1326` | Insufficient balance |
| `E1337` | Duplicate request: settle from the notification; never re-roll `externalTrxId` |
| `E1343` | Number not whitelisted (Limited Production) |
| `E1850` / `E1851` / `E1855` | OTP invalid / expired / bad reference number |

A response with no `statusCode` is not a success. It surfaces as `BAD_RESPONSE`.

Transport failures (no Applink status) surface as `ApplinkError` codes:
- `TIMEOUT` (10 s)
- `NETWORK`
- `BAD_RESPONSE`
- `HTTP_<n>`
- `CONFIG` (live mode without credentials)

## Testing

Both tools run the Applink skill **unmodified** from a local clone. The skill's licence forbids copying it into this repo.

```bash
git clone https://github.com/hSenidMobileCPaaS/Applink-as-a-Skill.git ../applink-skill
export APPLINK_SKILL_DIR=../applink-skill
npm run contract-test                          # outbound bodies vs the skill's mock (tools/mock-applink.mjs launches it)
node tools/test-callbacks.mjs http://localhost:3000   # skill's callback script → our /api/callbacks/<type>/<CALLBACK_TOKEN>
```
