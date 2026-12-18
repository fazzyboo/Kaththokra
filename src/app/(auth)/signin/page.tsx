import type { Metadata } from "next";
import { SignIn } from "./SignIn";

export const metadata: Metadata = {
  title: "সাইন ইন",
  description: "বাংলালিংক নম্বর দিয়ে সাইন ইন বা অ্যাকাউন্ট খুলুন। Sign in or create an account with your Banglalink number.",
};

export default async function SignInPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = (await searchParams).next;
  return <SignIn next={typeof raw === "string" ? raw : null} />;
}
