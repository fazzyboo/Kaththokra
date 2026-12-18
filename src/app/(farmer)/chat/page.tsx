import { Suspense } from "react";
import { Chat } from "@/components/chat/Chat";

export default function ChatPage() {
  // Chat reads ?q= (a question prepared by another page), which needs a Suspense boundary.
  return (
    <Suspense fallback={null}>
      <Chat />
    </Suspense>
  );
}
