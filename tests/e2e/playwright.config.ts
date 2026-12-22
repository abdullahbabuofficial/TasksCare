import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, devices } from "@playwright/test";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");

const publicUrl = process.env.PUBLIC_URL?.trim();
const skipWeb = process.env.PW_SKIP_WEB_SERVER === "1" || Boolean(publicUrl);
const built = process.env.PW_BUILT === "1";
const previewUrl = "http://127.0.0.1:4173";
const previewCmd = built
  ? "npx vite preview --host 127.0.0.1 --port 4173"
  : "npm run build && npx vite preview --host 127.0.0.1 --port 4173";

export default defineConfig({
  testDir: here,
  testMatch: /.*\.spec\.ts$/,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: publicUrl || previewUrl,
    trace: "on-first-retry",
    ...devices["Desktop Chrome"],
    ...(process.env.PW_CHROMIUM_EXECUTABLE_PATH
      ? { launchOptions: { executablePath: process.env.PW_CHROMIUM_EXECUTABLE_PATH } }
      : {}),
  },
  ...(!skipWeb
    ? {
        webServer: {
          command: previewCmd,
          cwd: repoRoot,
          url: previewUrl,
          timeout: 180_000,
          reuseExistingServer: !process.env.CI,
        },
      }
    : {}),
});
