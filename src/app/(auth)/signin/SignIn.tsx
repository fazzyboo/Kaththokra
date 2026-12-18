"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { AuthFlow } from "@/components/auth/AuthFlow";
import { Skeleton } from "@/components/ui/Display";
import { safeNext } from "@/lib/nav";
import { useSession } from "@/lib/session";

/** /signin?next=… — one page for sign in and sign up. */
export function SignIn({ next: rawNext }: { next: string | null }) {
  const next = safeNext(rawNext);
  const router = useRouter();
  const { ready, msisdnMasked, profileComplete } = useSession();
  const done = ready && !!msisdnMasked && profileComplete;

  // Already signed in with a complete profile (or just finished): go on.
  useEffect(() => {
    if (done) router.replace(next);
  }, [done, next, router]);

  if (!ready || done)
    return (
      <div className="space-y-4 pt-1" aria-busy="true">
        <Skeleton className="h-9 w-4/5" />
        <Skeleton className="h-5 w-full" />
        <Skeleton className="mt-4 h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    );

  return <AuthFlow next={next} />;
}
