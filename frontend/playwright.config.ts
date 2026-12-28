import { defineConfig, devices } from "@playwright/test";

const python = process.env.PYTHON || "python";
const external = process.env.E2E_URL;

export default defineConfig({
  testDir: "./e2e", timeout: 40_000, expect: { timeout: 10_000 }, fullyParallel: true, workers: 3, retries: process.env.CI ? 1 : 0, reporter: "list",
  use: { baseURL: external || "http://127.0.0.1:3100", trace: "retain-on-failure" },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } }, { name: "phone", use: { ...devices["Pixel 7"] } }],
  webServer: external ? undefined : [
    { command: `${python} -m uvicorn app.main:app --port 8100`, cwd: "../backend", url: "http://127.0.0.1:8100/api/options", env: { INDEX_DIR: "seed", LIVE_SEARCH: "false", RATE_LIMITS: "false" }, reuseExistingServer: false },
    { command: "npx next start -p 3100", url: "http://127.0.0.1:3100/", env: { API_BASE_URL: "http://127.0.0.1:8100" }, reuseExistingServer: false },
  ],
});
