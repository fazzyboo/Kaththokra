import type { Tx } from "./i18n";

/*
  Packages: the offers on the farmer page /packages, written by admins.
  What the button does decides where the price comes from, so a package can never show
  a different price from the one Banglalink charges.
*/

export const PACKAGE_KINDS = ["prescription", "alerts", "free", "soon"] as const;
/**
 * prescription = the pay-per-diagnosis flow (Settings price, per prescription)
 * alerts       = the SMS alert subscription (Settings price, per month)
 * free         = the free tools
 * soon         = announced only: its own price, no button
 */
export type PackageKind = (typeof PACKAGE_KINDS)[number];

export const PACKAGE_PERIODS = ["once", "month", "season"] as const;
export type PackagePeriod = (typeof PACKAGE_PERIODS)[number];

export type PackageInput = {
  name: Tx;
  description: Tx;
  features: Tx[];
  kind: PackageKind;
  /** Used for "soon" only. */
  price: number;
  period: PackagePeriod;
  highlighted: boolean;
  visible: boolean;
  /** Lower comes first. */
  order: number;
};

export type PackageRow = PackageInput & { id: string };

export const PACKAGE_MAX_FEATURES = 8;
