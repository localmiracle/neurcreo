import { defineConfig } from "@playwright/test";
const port = Number(process.env.E2E_PORT || 3411);
export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  timeout: 60000,
  use: {
    baseURL: "http://127.0.0.1:" + port,
    viewport: { width: 1440, height: 960 },
    launchOptions: {
      ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
        ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
        : {}),
    },
  },
  webServer: {
    command: "npm run start -- --hostname 127.0.0.1 --port " + port,
    url: "http://127.0.0.1:" + port,
    reuseExistingServer: false,
    timeout: 60000,
    env: { COOKIE_SECURE: "false", REGISTRATION_OPEN: "true" },
  },
});
