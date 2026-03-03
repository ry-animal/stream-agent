/**
 * React entry point.
 *
 * StrictMode is enabled to surface side effects in development.
 * BrowserRouter + Routes provide client-side navigation between Chat and Dashboard.
 */

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import "./styles/index.css";
import { AppShell } from "./AppShell.js";
import { App } from "./App.js";
import { Dashboard } from "./pages/Dashboard.js";

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("Root element #root not found");

createRoot(rootEl).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<App />} />
          <Route path="/dashboard" element={<Dashboard />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>
);
