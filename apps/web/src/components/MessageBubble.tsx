/**
 * MessageBubble — renders a single chat message.
 *
 * Two variants:
 *  - user      — right-aligned, accent background
 *  - assistant — left-aligned, neutral background
 *  - streaming — same as assistant but shows a blinking cursor
 *
 * The `isStreaming` prop is set only for the live typing bubble;
 * committed messages always render as plain text.
 */

import type { Message } from "@stream-agent/shared";

interface Props {
  message: Pick<Message, "role" | "content">;
  isStreaming?: boolean;
}

export function MessageBubble({ message, isStreaming = false }: Props) {
  const isUser = message.role === "user";
  return (
    <div className={`flex flex-col max-w-[75%] ${isUser ? "self-end items-end" : "self-start items-start"}`}>
      <div
        className={`px-[15px] py-[11px] whitespace-pre-wrap break-words text-[15px] leading-[1.55] ${
          isUser
            ? "bg-user-bg border border-accent-dim rounded-[18px] rounded-br-[6px]"
            : "bg-surface border border-border rounded-[18px] rounded-bl-[6px]"
        }`}
      >
        {message.content}
        {isStreaming && (
          <span
            className="inline-block w-[2px] h-[1.1em] bg-accent align-text-bottom ml-[2px] rounded-[1px] animate-blink"
            aria-hidden="true"
          />
        )}
      </div>
      <div className="text-[11px] text-muted mt-[5px] px-1">
        {isUser ? "You" : "Agent"}
      </div>
    </div>
  );
}
