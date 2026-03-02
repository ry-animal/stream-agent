/**
 * InputBar — the message composition area.
 *
 * Features:
 *  - Auto-resize textarea (up to 5 lines).
 *  - Disabled while agent is responding (prevents double-sends).
 *  - Submit on Enter; Shift+Enter inserts a newline.
 *  - Send button for mouse/touch users.
 */

import { type FormEvent, type KeyboardEvent, useRef, useState } from "react";
import type { AgentStatus } from "@stream-agent/shared";

interface Props {
  onSend: (content: string) => void;
  agentStatus: AgentStatus;
  disabled: boolean;
}

export function InputBar({ onSend, agentStatus, disabled }: Props) {
  const [value, setValue] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const isBusy = agentStatus === "thinking" || agentStatus === "streaming";
  const isDisabled = disabled || isBusy;

  function submit() {
    const trimmed = value.trim();
    if (!trimmed || isDisabled) return;
    onSend(trimmed);
    setValue("");
    // Reset textarea height after clearing.
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    submit();
  }

  function handleInput() {
    const el = textareaRef.current;
    if (!el) return;
    // Auto-grow the textarea up to ~5 lines.
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }

  return (
    <form className="flex items-end gap-[10px] px-4 py-[14px]" onSubmit={handleSubmit}>
      <textarea
        ref={textareaRef}
        className="flex-1 resize-none border border-border rounded-[12px] bg-surface text-inherit text-[15px] leading-[1.55] px-[14px] py-[10px] outline-none max-h-[140px] overflow-y-auto transition-colors duration-150 focus:border-accent placeholder:text-muted disabled:opacity-50 disabled:cursor-not-allowed"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={handleKeyDown}
        onInput={handleInput}
        placeholder={isBusy ? "Agent is responding…" : "Message… (Enter to send)"}
        disabled={isDisabled}
        rows={1}
        aria-label="Message input"
      />
      <button
        type="submit"
        className="shrink-0 w-[38px] h-[38px] rounded-full bg-accent text-white text-lg cursor-pointer flex items-center justify-center transition-[background-color,opacity] duration-150 leading-none enabled:hover:bg-accent-hover disabled:opacity-40 disabled:cursor-not-allowed"
        disabled={isDisabled || !value.trim()}
        aria-label="Send message"
      >
        {isBusy ? "…" : "↑"}
      </button>
    </form>
  );
}
