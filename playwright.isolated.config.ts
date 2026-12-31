import { defineConfig, devices } from "@playwright/test";
import { authenticatedStorageStatePath } from "./e2e/support/auth-state";
import { readIsolatedRun } from "./scripts/isolated-e2e-guard.mjs";

/**
 * For `npm run test:e2e:drafts` only, which starts the server and the database.
 * There is deliberately no `webServer`, so nothing here can start or reuse one,
 * and no `.env` file is read.
 */
export default defineConfig({
  testDir: "./e2e",
  outputDir: "output/playwright/isolated-results",
  workers: 1,
  reporter: "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: readIsolatedRun(process.env).baseURL,
    trace: "retain-on-failure",
  },
  projects: [
    { name: "auth-setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "first-visit",
      dependencies: ["auth-setup"],
      testMatch: /isolated-first-visit\.setup\.ts/,
      use: { storageState: authenticatedStorageStatePath },
    },
    {
      name: "two-browsers",
      testMatch: /cross-device-drafts\.spec\.ts/,
      use: { storageState: authenticatedStorageStatePath },
    },
  ],
});
