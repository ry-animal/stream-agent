/**
 * WebSocketContext — provides the WS `send` function to all routes.
 *
 * By hoisting `useWebSocket()` into AppShell and exposing `send` via context,
 * the WS connection persists when navigating between Chat and Dashboard.
 */

import { createContext, useContext } from "react";
import type { WSSend } from "../hooks/useWebSocket.js";

export const WebSocketContext = createContext<WSSend | null>(null);

export function useWSSend(): WSSend {
  const send = useContext(WebSocketContext);
  if (!send) throw new Error("useWSSend must be used within WebSocketContext");
  return send;
}
