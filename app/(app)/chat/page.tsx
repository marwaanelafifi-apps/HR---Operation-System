import { Suspense } from "react";
import { ChatWorkspace } from "@/components/chat-workspace";

export default function ChatPage() {
  // The open conversation lives in ?c=, read with useSearchParams.
  return <Suspense><ChatWorkspace /></Suspense>;
}
