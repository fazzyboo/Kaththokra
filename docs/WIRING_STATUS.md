# Wiring status — F0 backend health check

Date: 2026-11-28 · Branch: `wiring` (from `backend-untested`) · Modes: `APPLINK_MODE=mock`, `GEMINI_MODE=mock`

**Result: all four acceptance checks pass.** No frontend file was changed.

| Check | Result |
|---|---|
| `npm run typecheck` | pass, 0 errors (before and after fixes) |
| `npm run build` | pass (Next 16, 33 static pages + API routes) |
| `npm test` | 3/3 pass |
| `npm run indexes` / `npm run seed` | 34 indexes; settings + 12 KB entries |
| Mock payment flow | reaches `PAID`; prescription readable with the farmer cookie, 403 without |
| Contract test | 11/11 pass, mock report 11/11 OK |
| Callback test (skill script) | 16/16 pass (200 `S1000`) |

## 1. Build

Typecheck and build were already clean on `backend-untested`, so no build fixes were needed. One warning is harmless: Next ignores a stray `C:\Users\USER\package-lock.json` outside the repo.

## 2. Mock flow (curl)

`tests/fixtures/leaf.jpg` (64×64 JPEG, 817 B) was added.

1. `GET /api/health` → `{"ok":true,"db":"up","modes":{"applink":"mock","gemini":"mock"}}`
2. `GET /api/config` → `{"priceRx":5,"priceSubMonthly":20,"confidenceGate":0.75,"ussdCode":"*XXX#","helpline":"16123"}`
3. `POST /api/diagnose` (scenario `confident`) → `CONFIDENT`, top3 `RICE_BLAST 0.86 …`
4. `POST /api/auth/otp/request` → `{requestId}`. Then `/verify` → `{msisdnMasked}` and a `kk_f` cookie (90 d).
5. `POST /api/pay/initiate` → `{paymentId, otpExpiresAt}`
6. `POST /api/pay/[id]/otp` → `{result:"accepted"}`
7. `GET /api/pay/[id]` → `VERIFYING` ×2–3, then `PAID` with `prescriptionRef`
8. `GET /api/prescriptions/[ref]` → full prescription, `treatment` and `diseaseName` (`sms: "SENT"`)

Error paths were also checked:

| Case | Response |
|---|---|
| `wrong_once` | 400 `{error:{code:"WRONG_CODE",attemptsLeft:2}}`, then `accepted` |
| `low_balance` | 402 `{error:{code:"E1308"}}`; poll → `{status:"FAILED",failureCode:"E1308"}` |
| Auth OTP `000000` | 400 `WRONG_CODE` |

Only Banglalink numbers (019/014) are accepted. Any other number gets 400 `"Enter a Banglalink number (019 or 014)"`, which is by design.

## 3. Applink review: mismatches found and fixed

The review was checked against the official contracts via the Applink skill (`hSenidMobileCPaaS/Applink-as-a-Skill` @ `3f3a672`, rules from `skills/applink-review`). `/plugin install` isn't available in this environment, so the skill was cloned and run directly. The full contract is now in `docs/APPLINK_CONTRACTS.md`.

| # | Severity | Where | Mismatch | Fix |
|---|---|---|---|---|
| 1 | High | `bodies.ts`, `types.ts`, `admin-subscribers.ts`, `mock.ts` | `getSubscriberChargingInfo` sent `subscriberId` (singular) and read a flat response. The contract is `subscriberIds: string[]` (max 10), and the answer comes back per number in `destinationResponses[]`. | Body takes 1–10 numbers. Reconcile makes one call per batch of 10 and branches on each entry's `statusCode`. |
| 2 | High | `bodies.ts`, `types.ts` | `/ussd/send` had no `version` field; it is required. | `version: "1.0"` added. |
| 3 | High | `http/callbacks.ts`, all callback routes | Rejected callbacks returned 403 (token/password) or 400 (JSON/schema). The contract is always HTTP 200 `S1000`; anything else causes redelivery. | `acceptCallback()` acknowledges and drops every rejected payload. Only our own DB outage still gives 5xx. |
| 4 | High | `callbacks/ussd/[token]/route.ts` | The route ran the whole state machine and `/ussd/send` before acknowledging. The ack must come first. | Ack at once; `handleUssdCallback` runs in `after()`. Its inbox dedupe is unchanged. |
| 5 | High | `http/callbacks.ts` | `applicationId` was not checked on SMS-MO, USSD or subscription notifications. | It must equal `APPLINK_APP_ID` or `APPLINK_DEALER_APP_ID`, else ack and drop. |
| 6 | High | `services/payment.ts` | A partial charge (`P1003`, or `S1000` with `balanceDue` > 0) was settled, or marked FAILED. `balanceDue` was ignored. | Partial charges never settle. The payment keeps its status with `failureCode: "PARTIAL:<code>"` and is flagged by expire-payments after 15 min. Verified end to end: partial → still `VERIFYING`; full → `PAID`. |
| 7 | High | `callbacks/caas/[token]/route.ts` | Dedupe key `externalTrxId:statusCode` dropped a full `S1000` that arrived after a partial `S1000` as a "duplicate". This was found while testing #6. | Key is now `externalTrxId:statusCode:balanceDue`. |
| 8 | High | `services/payment.ts`, `services/identity.ts` | Every `E…` code on OTP verify was counted as "wrong code", including `E1313` (auth), transient and expired codes. | `E1850` → `WRONG_CODE`. `E1851`/`E1855` → `EXPIRED` (410). Other codes give the attempt back and surface the error (502). |
| 9 | Medium | `errors.ts`, `payment.ts`, `ussd.ts` | `E1326` (insufficient balance) was not handled; only `E1308` was. | `isLowBalance()` covers both. The API still returns `E1308`, the code the frontend expects. |
| 10 | Medium | `errors.ts` | `isSuccess()` treated a response **without** `statusCode` as success. | A missing `statusCode` is now `BAD_RESPONSE`. |
| 11 | Medium | `errors.ts` | `WRONG_OTP` was marked as a placeholder, and the code classes were not defined. | `E1850` is confirmed. All 29 published codes are classified (`STATUS_CLASS`), with `isRetryable` / `isConfiguration`. `E1317`/`E1342`/`E1343` → 422. |
| 12 | Medium | `payment.ts`, `identity.ts`, `types.ts` | Response fields were typed as required, so a failure body could store `requestCorrelator: undefined`. | Response fields are optional. A debit without `requestCorrelator`, or an OTP request without `referenceNo`, → `BAD_RESPONSE`. A mismatched echoed `externalTrxId` is logged. |
| 13 | Medium | `http/callbacks.ts` | Rejected bodies were logged in full (redacted). That still included MO SMS text, which is user content. | Only field names are logged. |
| 14 | Low | `types.ts` | `ChargingNotification` was missing `currency`, `statusDetail` and `version`. | Added; stored in the inbox payload. |

Already correct and left unchanged:
- `Currency` (capital C) on debit; `sourceAddress` on CaaS verify; `referenceNo` = `requestCorrelator`
- string-typed values; one `tel:` helper; `destinationAddresses` array
- debit never retried, and `externalTrxId` created before the call
- constant-time token and password comparison; password never stored
- inbox dedupe; HTTP-200-with-`E…` handled as an error; 10 s timeout; Fixie proxy

## 4. Contract test and callback test

**Licence note.** The skill is proprietary. It may be installed and run unmodified, but not copied or modified into this repo. So `tools/` holds our own launchers, not the skill's files:

- `tools/mock-applink.mjs` starts the skill's `scripts/mock-applink.mjs` from `APPLINK_SKILL_DIR`.
- `tools/test-callbacks.mjs` runs the skill's `scripts/test-callbacks.sh` through a local proxy. The proxy maps the skill's paths (`/api/applink/sms/receive`, …) to ours (`/api/callbacks/<type>/<CALLBACK_TOKEN>`).

To run them:
```bash
git clone https://github.com/hSenidMobileCPaaS/Applink-as-a-Skill.git ../applink-skill
APPLINK_SKILL_DIR=../applink-skill npm run contract-test
APPLINK_SKILL_DIR=../applink-skill node tools/test-callbacks.mjs http://localhost:3000
```

**Contract test (`scripts/contract-test.ts`).**
- The old test passed any reply that had a `statusCode`, including the mock's `E1312` "invalid request". It also passed the port in a form the mock ignores.
- On the **original** bodies it reported 11/11 "passed", while the mock's report showed 3 BAD bodies: charging-info `subscriberIds`, and USSD `version` ×2.
- The test now requires the endpoint's success code (`S1000`, or `P1003` for debit) **and** an OK verdict from the mock's `GET /__report`.
- Result after the fixes: **11/11 pass, mock report 11/11 OK, 0 warnings.**

**Callback test.** **16/16 pass**:
- 9 valid payloads
- 5 hostile: malformed JSON, empty body, wrong `applicationId`, missing fields, 5000-character message
- 2 idempotency

The logs confirm:
- Duplicates are processed once (`callback.duplicate`).
- The wrong `applicationId` is dropped.
- The placeholder subscription password is dropped (as it should be).
- Unknown `externalTrxId`s are logged as `pay.settle_unknown_trx` and nothing is settled.

## 5. Response shapes vs `src/lib/types.ts` / `src/lib/api.ts` (input for F1–F7)

`Diagnosis` and `Prescription` match `types.ts`. The rest of the contract, which lives in `src/lib/api.ts`, does not match. Each adapter below is needed when the mocks are replaced.

| Endpoint | Real response | Frontend expects | Action |
|---|---|---|---|
| `POST /api/diagnose` | `Diagnosis` + optional `prescriptionRef`, `reviewTicket` | `Diagnosis` | Matches. `upazila` is `""` when not sent (mock defaults to `"SRJ-ULL"`) |
| `POST /api/pay/initiate` | `{ paymentId, otpExpiresAt }` | `PayInit { paymentId, externalTrxId, correlator, statusCode: "P1003" }` | **Mismatch.** The backend deliberately keeps `requestCorrelator`/`externalTrxId` server-side. Drop them from `PayInit`; add `otpExpiresAt` |
| `POST /api/pay/[id]/otp` | 200 `{result:"accepted"}` · 400 `WRONG_CODE {attemptsLeft}` · 402 `E1308` · 410 `EXPIRED` · 423 `LOCKED` · 502 other | `OtpResult = "accepted" \| "wrong" \| "E1308"` | **Mismatch.** Map from HTTP status/`error.code`. The UI needs states for `EXPIRED`, `LOCKED` and `attemptsLeft` |
| `GET /api/pay/[id]` | `{ status, stage, prescriptionRef?, failureCode? }`. `status` can be any `PaymentStatus`; PAID/FULFILLED/DELIVERED collapse to `"PAID"` | `"VERIFYING" \| "PAID"` | **Mismatch.** Also handle `FAILED` (with `failureCode`), `EXPIRED` and `OTP_SENT`. Read `prescriptionRef` here |
| `POST /api/auth/otp/request` | `{ requestId }` (`o-…`) | `{ referenceNo }` | **Mismatch.** Rename; Applink's `referenceNo` never leaves the server |
| `POST /api/auth/otp/verify` | 200 `{ msisdnMasked }` + `kk_f` cookie · 400 `WRONG_CODE {attemptsLeft}` · 410 `EXPIRED` | `"REGISTERED" \| "WRONG"` | **Mismatch.** Map from status |
| `GET /api/prescriptions/[ref]` | `Prescription` + `treatment` + `diseaseName` | `Prescription` (treatment looked up from `DISEASES`) | Superset. `msisdn` is the full `8801…`, the same as the mock data |
| Errors (all) | `{ error: { code, message, ...details } }`. Details are spread into `error`, e.g. `error.attemptsLeft` | — | One fetch helper should parse this |

Not exercised in F0 (shapes unverified):
- `/api/diagnose/[id]/answer` and `/review`
- `/api/subscribe*`, `/api/unsubscribe`, `/api/subscription`
- `/api/me`
- `/api/dealer/*`, `/api/admin/*`
- `/api/ussd/simulate`
- `/api/jobs/*`

`src/lib/admin-data.ts` holds the admin types (e.g. `SubRow`), which the admin services import directly.

## 6. Open items (not fixed in F0)

- **Callback token in access logs.** The token is in the URL path, so `next dev` and Vercel request logs print it. Treat those logs as sensitive, or ask Applink whether a header is possible (it isn't today).
- **Callback hardening.** Applink's egress IPs are not allow-listed, and the callback routes are not rate-limited. Both are recommended by the skill.
- **`/otp/request` costs money per sign-in.** The skill flags paid calls on login paths. Ours is per number-verification and rate-limited (3 per 10 min per number); confirm this is acceptable.
- **`applicationMetaData.client: "WEBAPP"`** is unverified. The docs describe it as "web browser or mobile app", and the sample uses `"MOBILEAPP"`. Confirm the accepted value with Applink.
- **`.env.local` has `GEMINI_MODE=live`.** F0 ran with `GEMINI_MODE=mock` set as a process variable; the file was not edited.
- **`APPLINK_SKILL_DIR`.** The contract and callback tests need a local clone of the skill. CI would need the same, which the licence allows.
- **`next-env.d.ts`.** `next dev` and `next build` rewrite it (`.next/dev/types` vs `.next/types`). Don't commit that churn.
