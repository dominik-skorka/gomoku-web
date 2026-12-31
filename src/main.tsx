import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { loadConfig } from "./lib/config";
import { loadLocale } from "./lib/i18n";
import { loadLevels } from "./lib/shippedLevels";
import "./index.css";

const root = document.getElementById("root");
if (!root) throw new Error("#root missing from index.html");

// Runtime configuration first (config.json, levels-v1.json, locales/<lang>.json):
// each falls back to the copy bundled at build time, so the page always renders.
await Promise.all([loadConfig(), loadLevels(), loadLocale()]);

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={new QueryClient()}>
      {/* This module is the main script: `/assets/index-<hash>.js` once built. */}
      <App script={new URL(import.meta.url).pathname} />
    </QueryClientProvider>
  </StrictMode>,
);
