/**
 * Zustand metrics store — holds the latest MetricsSnapshot from the server.
 *
 * Updated by useWebSocket when a "server:metrics:snapshot" envelope arrives.
 * Consumed by the Dashboard page for real-time display.
 */

import { create } from "zustand";
import type { MetricsSnapshot } from "@stream-agent/shared";

interface MetricsState {
  snapshot: MetricsSnapshot | null;
  setSnapshot: (snapshot: MetricsSnapshot) => void;
}

export const useMetricsStore = create<MetricsState>((set) => ({
  snapshot: null,
  setSnapshot: (snapshot) => set({ snapshot }),
}));
