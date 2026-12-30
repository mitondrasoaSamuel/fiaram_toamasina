import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

/**
 * Tests de bout en bout sur un build de production branché sur la base de TEST.
 * Prérequis : `npm run build` (copie aussi les fichiers statiques dans le build standalone).
 */
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "fr-FR",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, testIgnore: /responsive/ },
    { name: "mobile", use: { ...devices["Pixel 7"] }, testMatch: /responsive/ },
  ],
  webServer: {
    command: `node .next/standalone/server.js`,
    port: PORT,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      PORT: String(PORT),
      HOSTNAME: "localhost",
      DATABASE_URL: process.env.DATABASE_URL_TEST ?? "",
      APP_URL: `http://localhost:${PORT}`,
      COOKIE_SECURE: "false",
      SMTP_HOST: "",
    },
  },
});
