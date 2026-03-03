/**
 * ConversationList — dropdown panel showing all conversations.
 *
 * Renders a button in the header that, when clicked, opens a popover listing
 * all conversations sorted by updatedAt desc. The active conversation is
 * highlighted. A "New Chat" button at the top starts a fresh conversation.
 */

import { useRef, useState } from "react";
import type { Conversation } from "@stream-agent/shared";

interface ConversationListProps {
  conversations: Conversation[];
  activeConvId: string | null;
  onSwitch: (convId: string) => void;
  onNewChat: () => void;
}

export function ConversationList({
  conversations,
  activeConvId,
  onSwitch,
  onNewChat,
}: ConversationListProps) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const sorted = [...conversations].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );

  const handleSwitch = (convId: string) => {
    onSwitch(convId);
    setOpen(false);
  };

  const handleNewChat = () => {
    onNewChat();
    setOpen(false);
  };

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-2.5 py-1 rounded text-sm text-muted hover:text-white hover:bg-surface-2 transition-colors"
        aria-label="Conversations"
        aria-expanded={open}
      >
        <ChatBubbleIcon />
        <span className="hidden sm:inline">Chats</span>
        <ChevronIcon open={open} />
      </button>

      {open && (
        <>
          {/* Backdrop — closes on outside click */}
          <div
            className="fixed inset-0 z-10"
            onClick={() => setOpen(false)}
            aria-hidden
          />

          <div className="absolute right-0 top-full mt-1 z-20 w-64 rounded-lg border border-border bg-[#0f0f10] shadow-lg overflow-hidden">
            {/* New Chat */}
            <button
              onClick={handleNewChat}
              className="w-full flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-accent hover:bg-surface-2 transition-colors border-b border-border"
            >
              <PlusIcon />
              New Chat
            </button>

            {/* Conversation list */}
            <div className="max-h-72 overflow-y-auto chat-scroll">
              {sorted.length === 0 ? (
                <p className="px-3 py-4 text-xs text-muted text-center">
                  No conversations yet
                </p>
              ) : (
                sorted.map((conv) => (
                  <button
                    key={conv.id}
                    onClick={() => handleSwitch(conv.id)}
                    className={`w-full text-left px-3 py-2.5 hover:bg-surface-2 transition-colors border-b border-border/50 last:border-0 ${
                      conv.id === activeConvId ? "bg-accent/10" : ""
                    }`}
                  >
                    <p
                      className={`text-sm truncate ${
                        conv.id === activeConvId ? "text-accent font-medium" : "text-white"
                      }`}
                    >
                      {conv.title}
                    </p>
                    <p className="text-xs text-muted mt-0.5">
                      {formatDate(conv.updatedAt)}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ── Micro icons (inline SVG, no extra dependency) ────────────────────────────

function ChatBubbleIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <path d="M2 2h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5l-3 2V3a1 1 0 0 1 1-1z" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
      <path d="M8 2a1 1 0 0 1 1 1v4h4a1 1 0 1 1 0 2H9v4a1 1 0 1 1-2 0V9H3a1 1 0 1 1 0-2h4V3a1 1 0 0 1 1-1z" />
    </svg>
  );
}

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      width="10"
      height="10"
      viewBox="0 0 10 10"
      fill="currentColor"
      aria-hidden
      style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s" }}
    >
      <path d="M1 3l4 4 4-4" stroke="currentColor" strokeWidth="1.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ── Date formatting ───────────────────────────────────────────────────────────

function formatDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / 86_400_000);

  if (diffDays === 0) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}
