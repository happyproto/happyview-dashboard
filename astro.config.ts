import { writeFile } from "node:fs/promises";
import { defineConfig } from "astro/config";
import type { AstroIntegration } from "astro";
import pkg from "./package.json" with { type: "json" };
import { shells } from "./src/base/astro/shells";
import { BASE_SHAPES } from "./src/base/shapes";
import { CORE_SHAPES } from "./src/core/shapes";

function version(): AstroIntegration {
  return {
    name: "version",
    hooks: {
      "astro:build:done": async ({ dir }) => {
        await writeFile(new URL("version.json", dir), `${JSON.stringify({ version: pkg.version })}\n`);
      },
    },
  };
}

/**
 * HappyView serves the embedded build under /dashboard and swaps the sentinel
 * for its BASE_PATH as it serves each file. The standalone build is for any
 * other host, at its root.
 */
export default defineConfig({
  output: "static",
  base: process.env.DASHBOARD_BASE || "/__HAPPYVIEW_BP__/dashboard",
  srcDir: "./src/base",
  publicDir: "./src/base/public",
  outDir: process.env.DASHBOARD_OUT || "./dist/embedded",
  integrations: [shells(["/", ...CORE_SHAPES, ...BASE_SHAPES]), version()],
  devToolbar: { enabled: false },
  server: { host: "127.0.0.1", port: 5173 },
  vite: {
    envPrefix: "VITE_",
    server: { strictPort: true },
  },
});
