/**
 * AppShell — top-level layout that wraps all routes.
 *
 * Responsibilities:
 *  1. Renders the nav header with Chat / Dashboard links.
 *  2. Owns the WebSocket connection (via useWebSocket) so it persists across routes.
 *  3. Provides `send` to descendants via WebSocketContext.
 *  4. Renders ConversationList in the header so it's accessible from all routes.
 */

import { useEffect, useRef } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useWebSocket } from "./hooks/useWebSocket.js";
import { WebSocketContext } from "./contexts/WebSocketContext.js";
import { StatusIndicator } from "./components/StatusIndicator.js";
import { ConversationList } from "./components/ConversationList.js";
import { useChatStore } from "./stores/chat-store.js";
import {
  switchConversation,
  createNewConversation,
  loadConversationList,
} from "./utils/conversation-actions.js";

export function AppShell() {
  const { send } = useWebSocket();
  const connectionStatus = useChatStore((s) => s.connectionStatus);
  const agentStatus = useChatStore((s) => s.agentStatus);
  const conversations = useChatStore((s) => s.conversations);
  const activeConvId = useChatStore((s) => s.activeConvId);

  // Load the conversation list once as soon as the WS connects, regardless of
  // which route the user landed on first.
  const listLoadedRef = useRef(false);
  useEffect(() => {
    if (connectionStatus === "connected" && !listLoadedRef.current) {
      listLoadedRef.current = true;
      void loadConversationList();
    }
  }, [connectionStatus]);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `px-3 py-1 rounded text-sm font-medium transition-colors ${
      isActive
        ? "bg-accent/20 text-accent"
        : "text-muted hover:text-white"
    }`;

  return (
    <WebSocketContext.Provider value={send}>
      <div className="flex flex-col h-full max-w-[760px] mx-auto border-x border-border">
        <header className="flex items-center justify-between px-5 py-3 border-b border-border bg-[#0f0f10] shrink-0">
          <nav className="flex items-center gap-4">
            <span className="text-lg font-semibold tracking-tight text-accent mr-2">
              Stream Agent
            </span>
            <NavLink to="/" className={linkClass}>Chat</NavLink>
            <NavLink to="/dashboard" className={linkClass}>Dashboard</NavLink>
          </nav>
          <div className="flex items-center gap-3">
            <ConversationList
              conversations={conversations}
              activeConvId={activeConvId}
              onSwitch={(convId) => void switchConversation(convId, send)}
              onNewChat={() => createNewConversation(send)}
            />
            <StatusIndicator
              connectionStatus={connectionStatus}
              agentStatus={agentStatus}
            />
          </div>
        </header>
        <Outlet />
      </div>
    </WebSocketContext.Provider>
  );
}
