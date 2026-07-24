import { defineConfig, devices } from "@playwright/test"

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3000"
const webServerHostname = new URL(baseURL).hostname
const npmCommand = process.platform === "win32" ? "npm.cmd" : "npm"

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./tests/global.setup.ts",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    screenshot: "only-on-failure",
    trace: "on-first-retry",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: `${npmCommand} run dev -- --hostname ${webServerHostname}`,
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
