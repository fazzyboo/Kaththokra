import type { ReactNode } from "react";
import { SessionNotice } from "@/components/SessionNotice";
import { BottomNav, ChatButton, FarmerMain, FarmerSideNav, TopBar } from "@/components/farmer/Shell";

export default function FarmerLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-paper lg:flex">
      <FarmerSideNav />
      <div className="min-w-0 flex-1">
        <TopBar />
        <FarmerMain>
          <SessionNotice />
          {children}
        </FarmerMain>
      </div>
      <ChatButton />
      <BottomNav />
    </div>
  );
}
