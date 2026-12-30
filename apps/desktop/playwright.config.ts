import { defineConfig, devices } from "@playwright/test";

/**
 * E2E em navegador de verdade (#163).
 *
 * O app sobe com os dados de demonstração (`VITE_MOCKS=1`): quem responde
 * `/api` é o próprio dev server, com os handlers de `packages/mocks`. Sem API
 * no ar, sem banco, sem conta — o teste roda em qualquer máquina e no CI.
 */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "VITE_MOCKS=1 npx vite --port 4173 --strictPort",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
