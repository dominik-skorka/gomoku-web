/// <reference types="vitest/config" />
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

/** Git revision baked into the bundle; the Docker build passes it as an env var. */
function revision(): string {
  if (process.env.GIT_SHA) return process.env.GIT_SHA;
  try {
    return execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "unknown";
  }
}

// The dev server proxies /api to a locally running Python API, so the
// browser talks to one origin in development exactly as it does behind Caddy.
const apiTarget = process.env.API_TARGET ?? "http://127.0.0.1:8000";
// A second server, for a config.json that lists it: the Rust API of gomoku-rs.
const apiRustTarget = process.env.API_RUST_TARGET ?? "http://127.0.0.1:8001";
// Keys starting with ^ are regular expressions: a plain "/api" would take /api-rust too.
const proxy = {
  "^/api/": { target: apiTarget, changeOrigin: true, rewrite: (path: string) => path.replace(/^\/api/, "") },
  "^/api-rust/": {
    target: apiRustTarget,
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/api-rust/, ""),
  },
};

const version = process.env.APP_VERSION ?? pkg.version;
const sha = revision().slice(0, 12);

/**
 * Emits /version.json: monitoring can tell which build is live without parsing
 * JS, and an open page that a newer one is there (`entry`, src/lib/version.ts).
 */
const versionFile: Plugin = {
  name: "gomoku-version-file",
  generateBundle(_, bundle) {
    const entry = Object.values(bundle).find((f) => f.type === "chunk" && f.isEntry);
    if (!entry) this.error("no entry script for version.json");
    this.emitFile({
      type: "asset",
      fileName: "version.json",
      source: `${JSON.stringify({ component: "web", version, revision: sha, built: new Date().toISOString(), entry: `/${entry.fileName}` }, null, 2)}\n`,
    });
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss(), versionFile],
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __GIT_SHA__: JSON.stringify(sha),
  },
  server: { proxy },
  preview: { proxy },
  build: { target: "es2023", sourcemap: true },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    // In CI the result of every test is also saved, for the release.
    ...(process.env.CI && {
      reporters: ["default", "github-actions", "junit"],
      outputFile: { junit: "junit/unit.xml" },
    }),
  },
});
