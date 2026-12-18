import type { ReactNode } from "react";
import { Wordmark } from "@/components/Brand";
import { LangToggle } from "@/components/LangToggle";
import { BackToStart } from "./BackToStart";

/** Sign-in pages: logo, language and a way back. No bottom nav. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-paper">
      <header className="border-b border-line/70">
        <div className="mx-auto flex h-16 max-w-md items-center justify-between px-4">
          <Wordmark href="/" />
          <LangToggle />
        </div>
      </header>
      <main className="mx-auto max-w-md px-4 pb-16 pt-4">
        <BackToStart />
        {children}
      </main>
    </div>
  );
}
