import { defineConfig, devices } from "@playwright/test";

const remoteBaseURL = process.env.BASE_URL?.trim();
const isRemote = Boolean(remoteBaseURL);

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: isRemote ? 120_000 : 60_000,
  expect: {
    timeout: isRemote ? 30_000 : 15_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: isRemote ? 1 : 0,
  use: {
    baseURL: remoteBaseURL || "http://localhost:3100",
    navigationTimeout: isRemote ? 90_000 : 30_000,
    actionTimeout: isRemote ? 30_000 : 15_000,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  ...(isRemote
    ? {}
    : {
        webServer: {
          command: "pnpm exec tsx --conditions=react-server scripts/e2e-server.ts",
          url: "http://localhost:3100/login",
          reuseExistingServer: !process.env.CI,
          timeout: 180_000,
        },
      }),
});
