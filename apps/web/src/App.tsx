/**
 * App — the Chat page (rendered at "/").
 *
 * Header and WS connection are managed by AppShell — this component
 * focuses solely on the chat layout: message window + input bar.
 */

import { ChatWindow } from "./components/ChatWindow.js";
import { InputBar } from "./components/InputBar.js";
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
    <>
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
    </>
  );
}
