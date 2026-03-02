/**
 * ChatWindow — the main scrollable message list.
 *
 * Renders:
 *  1. All committed messages (from Zustand messages[]).
 *  2. A live "streaming" bubble if streamingContent is non-empty.
 *
 * Auto-scrolls to the bottom whenever messages or streamingContent updates,
 * unless the user has manually scrolled up (to read history).
 */

import { useEffect, useRef } from "react";
import type { Message } from "@stream-agent/shared";
import { MessageBubble } from "./MessageBubble.js";

interface Props {
  messages: Message[];
  streamingContent: string;
  streamingMessageId: string | null;
}

export function ChatWindow({
  messages,
  streamingContent,
  streamingMessageId,
}: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  /** True while the user hasn't scrolled up to read history. */
  const isAtBottomRef = useRef(true);

  // Track whether the user is near the bottom.
  function handleScroll() {
    const el = containerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    isAtBottomRef.current = distanceFromBottom < 60;
  }

  // Auto-scroll on new content only if we were already at the bottom.
  useEffect(() => {
    if (isAtBottomRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, streamingContent]);

  const isEmpty = messages.length === 0 && !streamingContent;

  return (
    <div
      className="flex-1 overflow-y-auto px-5 py-6 flex flex-col gap-4 scroll-smooth chat-scroll"
      ref={containerRef}
      onScroll={handleScroll}
      role="log"
      aria-live="polite"
      aria-label="Chat messages"
    >
      {isEmpty ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-[10px] text-center text-muted">
          <p>Say hello!</p>
          <p className="text-[13px] max-w-[360px] leading-relaxed">
            Try asking about streaming, the event bus, Redis, reconnection, or
            architecture patterns.
          </p>
        </div>
      ) : (
        <>
          {messages.map((msg) => (
            <MessageBubble key={msg.id} message={msg} />
          ))}
          {streamingContent && (
            <MessageBubble
              key={streamingMessageId ?? "streaming"}
              message={{ role: "assistant", content: streamingContent }}
              isStreaming
            />
          )}
        </>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
