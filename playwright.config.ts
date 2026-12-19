import { defineConfig, devices } from "@playwright/test";

/**
 * E2E: Vite preview on 127.0.0.1:4173. If you already ran `npm run build`, set PW_BUILT=1 to skip rebuilding.
 * `PW_SKIP_WEB_SERVER=1`: do not start a server (run `npx vite preview` yourself on 4173).
 */
const skipWeb = process.env.PW_SKIP_WEB_SERVER === "1";
const built = process.env.PW_BUILT === "1";
const previewUrl = "http://127.0.0.1:4173";
const previewCmd = built
  ? "npx vite preview --host 127.0.0.1 --port 4173"
  : "npm run build && npx vite preview --host 127.0.0.1 --port 4173";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: previewUrl,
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
          url: previewUrl,
          timeout: 180_000,
          reuseExistingServer: !process.env.CI,
        },
      }
    : {}),
});
