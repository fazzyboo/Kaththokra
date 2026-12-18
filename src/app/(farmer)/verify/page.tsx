import { redirect } from "next/navigation";
import { signinHref } from "@/lib/nav";

/** Old number-verification page: sign-in now lives at /signin (keeps ?next=). */
export default async function VerifyPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).next;
  redirect(signinHref(typeof raw === "string" ? raw : "/prescriptions"));
}
