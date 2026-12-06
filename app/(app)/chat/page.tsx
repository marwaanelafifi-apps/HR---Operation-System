import { MessageSquare } from "lucide-react";
import { ChatWorkspace } from "@/components/chat-workspace";

export default function ChatPage() {
  return (
    <div className="pb-4">
      <header className="mb-6 flex flex-col gap-5 border-b border-slate-200/80 pb-5 dark:border-slate-800 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-700 dark:text-brand-300">
            <MessageSquare className="h-3.5 w-3.5" /> Messaging
          </div>
          <h1 className="text-3xl font-semibold tracking-[-0.04em] text-slate-950 dark:text-white sm:text-4xl">
            Chats
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500 dark:text-slate-400">
            Direct chats and team group conversations.
          </p>
        </div>
      </header>

      <ChatWorkspace />
    </div>
  );
}
