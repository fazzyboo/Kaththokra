import "server-only";
import { z } from "zod";
import { PACKAGE_KINDS, PACKAGE_MAX_FEATURES, PACKAGE_PERIODS } from "@/lib/package-types";
import type { PackageInput, PackageRow } from "@/lib/package-types";
import type { AdminAuth } from "../auth/session";
import { col } from "../db/collections";
import type { PackageDoc } from "../db/types";
import { notFound } from "../http/errors";
import { newPackageId, retryOnDuplicate } from "../lib/ids";
import { audit } from "./audit";
import { getSettings } from "./settings";

const tx = (max: number) => z.object({ bn: z.string().trim().min(1).max(max), en: z.string().trim().min(1).max(max) });

export const PackageParams = z.object({ id: z.string().regex(/^pk-[0-9a-f]{8}$/, "invalid package id") });

export const PackageBody = z
  .object({
    name: tx(60),
    description: tx(240),
    features: z.array(tx(120)).max(PACKAGE_MAX_FEATURES),
    kind: z.enum(PACKAGE_KINDS),
    price: z.number().min(0).max(10_000),
    period: z.enum(PACKAGE_PERIODS),
    highlighted: z.boolean(),
    visible: z.boolean(),
    order: z.number().int().min(0).max(999),
  })
  .strict();

const toRow = ({ _id, name, description, features, kind, price, period, highlighted, visible, order }: PackageDoc): PackageRow => ({
  id: _id,
  name,
  description,
  features,
  kind,
  price,
  period,
  highlighted,
  visible,
  order,
});

/** The price shown is the price charged: billed kinds always take it from Settings. */
async function priced(rows: PackageRow[]): Promise<PackageRow[]> {
  const s = await getSettings();
  return rows.map((p) => {
    if (p.kind === "prescription") return { ...p, price: s.priceRx, period: "once" };
    if (p.kind === "alerts") return { ...p, price: s.priceSubMonthly, period: "month" };
    if (p.kind === "free") return { ...p, price: 0, period: "once" };
    return p;
  });
}

export async function listPackages(opts: { visibleOnly: boolean }): Promise<PackageRow[]> {
  const packages = await col("packages");
  const docs = await packages
    .find(opts.visibleOnly ? { visible: true } : {})
    .sort({ order: 1, createdAt: 1 })
    .limit(50)
    .toArray();
  return priced(docs.map(toRow));
}

export async function addPackage(input: PackageInput, auth: AdminAuth): Promise<PackageRow> {
  const packages = await col("packages");
  const now = new Date();
  const doc = { ...input, createdAt: now, updatedAt: now };
  const { id } = await retryOnDuplicate(newPackageId, (id) => packages.insertOne({ _id: id, ...doc }));
  await audit(auth.admin._id, "package.add", "package", id, { name: input.name.en, kind: input.kind });
  return (await priced([toRow({ _id: id, ...doc })]))[0];
}

export async function updatePackage(id: string, input: PackageInput, auth: AdminAuth): Promise<PackageRow> {
  const packages = await col("packages");
  const doc = await packages.findOneAndUpdate({ _id: id }, { $set: { ...input, updatedAt: new Date() } }, { returnDocument: "after" });
  if (!doc) throw notFound("Package not found");
  await audit(auth.admin._id, "package.update", "package", id, { name: input.name.en, kind: input.kind, visible: input.visible });
  return (await priced([toRow(doc as PackageDoc)]))[0];
}

export async function deletePackage(id: string, auth: AdminAuth): Promise<void> {
  const packages = await col("packages");
  const doc = await packages.findOneAndDelete({ _id: id });
  if (!doc) throw notFound("Package not found");
  await audit(auth.admin._id, "package.delete", "package", id, { name: doc.name.en });
}
