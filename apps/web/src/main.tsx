/**
 * React entry point.
 *
 * StrictMode is enabled to surface side effects in development.
 * Note: StrictMode double-invokes effects — useWebSocket handles this via
 * the unmountedRef guard and cleanup returning close(1000).
 */

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/index.css";
import { App } from "./App.js";

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("Root element #root not found");

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>
);
