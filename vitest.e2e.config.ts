import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const dir = fileURLToPath(new URL(".", import.meta.url));

/**
 * Live-database e2e config. Kept separate from `vitest.config.ts` so the
 * standard `npm run test` pipeline never touches the network.
 *
 * Run with:
 *   $env:SUPABASE_SERVICE_ROLE_KEY = "<service role>"
 *   npm run test:e2e:money-flow
 */
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/e2e/**/*.test.ts"],
    fileParallelism: false,
    maxWorkers: 1,
    testTimeout: 120_000,
    hookTimeout: 360_000,
  },
  resolve: {
    alias: {
      "@": path.resolve(dir, "./src"),
    },
  },
});
