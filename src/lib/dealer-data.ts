import type { CropId } from "./types";

/**
 * Commission = 30% of developer share (BR R-9). Developer share modelled at 50% of ৳5.
 * Display copy only: real amounts come from GET /api/dealer/stats and /api/dealer/sales.
 */
export const DEALER_COMMISSION_RATE = 0.3;
export const DEV_SHARE_PER_RX = 2.5;

export type DealerSale = {
  ref: string;
  at: string;
  crop: CropId;
  diseaseCode: string;
  farmer: string; // masked
  status: "PAID" | "DELIVERED" | "FAILED" | "DISPUTED";
  commission: number;
};
