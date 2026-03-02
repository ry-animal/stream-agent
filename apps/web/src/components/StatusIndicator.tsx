/**
 * StatusIndicator — shows the current WebSocket connection + agent status.
 *
 * Renders as a small dot + label in the header.
 * The dot colour changes based on state:
 *  - green  = connected + idle
 *  - yellow = connecting / reconnecting / thinking / streaming
 *  - red    = disconnected
 */

import type { AgentStatus } from "@stream-agent/shared";
import type { ConnectionStatus } from "../stores/chat-store.js";

interface Props {
  connectionStatus: ConnectionStatus;
  agentStatus: AgentStatus;
}

const dotClasses: Record<"green" | "yellow" | "red", string> = {
  green:  "bg-status-green shadow-[0_0_6px_var(--color-status-green)]",
  yellow: "bg-status-yellow animate-pulse-dot",
  red:    "bg-status-red",
};

export function StatusIndicator({ connectionStatus, agentStatus }: Props) {
  const { label, color } = getStatus(connectionStatus, agentStatus);
  return (
    <div className="flex items-center gap-[7px]">
      <span className={`w-2 h-2 rounded-full shrink-0 ${dotClasses[color]}`} />
      <span className="text-[13px] text-muted">{label}</span>
    </div>
  );
}

function getStatus(
  conn: ConnectionStatus,
  agent: AgentStatus
): { label: string; color: "green" | "yellow" | "red" } {
  if (conn === "disconnected") return { label: "Disconnected", color: "red" };
  if (conn === "connecting") return { label: "Connecting…", color: "yellow" };
  if (conn === "reconnecting") return { label: "Reconnecting…", color: "yellow" };
  // Connected
  if (agent === "thinking") return { label: "Thinking…", color: "yellow" };
  if (agent === "streaming") return { label: "Responding…", color: "yellow" };
  if (agent === "error") return { label: "Agent error", color: "red" };
  return { label: "Connected", color: "green" };
}
