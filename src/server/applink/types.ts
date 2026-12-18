import "server-only";

/*
  Applink request/response shapes (docs/APPLINK_CONTRACTS.md).
  Request types exclude applicationId/password: client.ts adds them.
  Addresses are "tel:8801XXXXXXXXX" (toApplink() in src/server/lib/msisdn.ts).
*/

export type ApplinkPath =
  | "caas/direct/debit"
  | "caas/otp/verify"
  | "otp/request"
  | "otp/verify"
  | "subscription/send"
  | "subscription/query-base"
  | "subscription/getSubscriberChargingInfo"
  | "sms/send"
  | "ussd/send";

export type ApplinkApp = "farmer" | "dealer";

export type Credentials = { applicationId: string; password: string };

/** Every response may carry these; success is S1000 (P1003 for debit only). */
export type ApplinkStatus = { statusCode?: string; statusDetail?: string };

// ---------- CaaS ----------
export type DebitRequest = {
  externalTrxId: string;
  amount: string; // "5.00"
  paymentInstrumentName: "Mobile Account";
  subscriberId: string; // tel:880…
  Currency: "BDT";
};
/** Fields other than statusCode/statusDetail may be missing on a failure: read with a default. */
export type DebitResponse = ApplinkStatus & { requestCorrelator?: string; internalTrxId?: string; externalTrxId?: string; timeStamp?: string };

export type CaasOtpVerifyRequest = {
  referenceNo: string; // requestCorrelator from debit
  otp: string;
  sourceAddress: string; // tel:880…
};
export type CaasOtpVerifyResponse = ApplinkStatus;

/** Inbound charging notification (Applink → /api/callbacks/caas/<token>). */
export type ChargingNotification = {
  externalTrxId: string;
  internalTrxId: string;
  referenceId: string;
  paidAmount: string;
  TotalAmount: string;
  balanceDue: string;
  statusCode: string;
  statusDetail?: string;
  currency?: string;
  version?: string;
  timeStamp?: string;
};

// ---------- Subscriber OTP ----------
export type OtpRequestRequest = {
  subscriberId: string;
  applicationHash?: string;
  applicationMetaData?: { client: string; device?: string; os?: string; appCode?: string };
};
export type OtpRequestResponse = ApplinkStatus & { referenceNo?: string };

export type OtpVerifyRequest = { referenceNo: string; otp: string };
export type OtpVerifyResponse = ApplinkStatus & { subscriptionStatus?: string; subscriberId?: string };

// ---------- Subscription ----------
export type SubscriptionSendRequest = { subscriberId: string; action: "1" | "0" };
/** Decide register/unregister from subscriptionStatus, not from an error code. */
export type SubscriptionSendResponse = ApplinkStatus & { subscriptionStatus?: string };

export type QueryBaseRequest = Record<string, never>;
/** baseSize arrives as a string; accept a bare number too. */
export type QueryBaseResponse = ApplinkStatus & { baseSize?: string | number };

/** subscriberIds (plural, array, max 10). Every other endpoint uses singular subscriberId. */
export type ChargingInfoRequest = { subscriberIds: string[] };
export type ChargingInfoEntry = ApplinkStatus & {
  subscriberId: string;
  subscriptionStatus?: string;
  lastChargedDate?: string;
  lastChargedAmount?: string;
  numberType?: string;
};
export type ChargingInfoResponse = ApplinkStatus & { destinationResponses?: ChargingInfoEntry[] };

// ---------- SMS ----------
export type SmsSendRequest = {
  version: "1.0";
  message: string;
  destinationAddresses: string[];
  deliveryStatusRequest: "1" | "0";
};
export type SmsSendResponse = ApplinkStatus & {
  requestId?: string;
  destinationResponses?: { address?: string; messageId: string; statusCode: string; statusDetail?: string }[];
};

// ---------- USSD ----------
export type UssdSendRequest = {
  version: "1.0";
  sessionId: string;
  message: string;
  ussdOperation: "mt-cont" | "mt-fin";
  destinationAddress: string;
  encoding?: "440";
};
export type UssdSendResponse = ApplinkStatus & { requestId?: string; timeStamp?: string };

/** Path → [request, response]. Drives the types of applink(). */
export type ApplinkCalls = {
  "caas/direct/debit": [DebitRequest, DebitResponse];
  "caas/otp/verify": [CaasOtpVerifyRequest, CaasOtpVerifyResponse];
  "otp/request": [OtpRequestRequest, OtpRequestResponse];
  "otp/verify": [OtpVerifyRequest, OtpVerifyResponse];
  "subscription/send": [SubscriptionSendRequest, SubscriptionSendResponse];
  "subscription/query-base": [QueryBaseRequest, QueryBaseResponse];
  "subscription/getSubscriberChargingInfo": [ChargingInfoRequest, ChargingInfoResponse];
  "sms/send": [SmsSendRequest, SmsSendResponse];
  "ussd/send": [UssdSendRequest, UssdSendResponse];
};

export type ApplinkRequest<P extends ApplinkPath> = ApplinkCalls[P][0];
export type ApplinkResponse<P extends ApplinkPath> = ApplinkCalls[P][1];

export const APPLINK_PATHS: ApplinkPath[] = [
  "caas/direct/debit",
  "caas/otp/verify",
  "otp/request",
  "otp/verify",
  "subscription/send",
  "subscription/query-base",
  "subscription/getSubscriberChargingInfo",
  "sms/send",
  "ussd/send",
];
