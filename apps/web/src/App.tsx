/**
 * App — root layout shell.
 *
 * Structure:
 *   ┌─────────────────────────────┐
 *   │  header (title + status)    │
 *   ├─────────────────────────────┤
 *   │  ChatWindow (flex-grow)     │
 *   ├─────────────────────────────┤
 *   │  InputBar                   │
 *   └─────────────────────────────┘
 *
 * All state + WS lifecycle is managed by useChat — App is a pure
 * layout/composition component with no local state.
 */

import { ChatWindow } from "./components/ChatWindow.js";
import { InputBar } from "./components/InputBar.js";
import { StatusIndicator } from "./components/StatusIndicator.js";
import { useChat } from "./hooks/useChat.js";

export function App() {
  const {
    messages,
    streamingContent,
    streamingMessageId,
    agentStatus,
    connectionStatus,
    sendMessage,
  } = useChat();

  return (
    <div className="flex flex-col h-full max-w-[760px] mx-auto border-x border-border">
      <header className="flex items-center justify-between px-5 py-4 border-b border-border bg-[#0f0f10] shrink-0">
        <h1 className="text-lg font-semibold tracking-tight text-accent">Stream Agent</h1>
        <StatusIndicator
          connectionStatus={connectionStatus}
          agentStatus={agentStatus}
        />
      </header>

      <main className="flex-1 overflow-hidden flex flex-col">
        <ChatWindow
          messages={messages}
          streamingContent={streamingContent}
          streamingMessageId={streamingMessageId}
        />
      </main>

      <footer className="shrink-0 border-t border-border bg-[#0f0f10]">
        <InputBar
          onSend={sendMessage}
          agentStatus={agentStatus}
          disabled={connectionStatus !== "connected"}
        />
      </footer>
    </div>
  );
}
