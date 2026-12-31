import { defineConfig, devices } from "@playwright/test";
import { INSTANTE_DO_SNAPSHOT } from "./e2e/instante-do-snapshot";

/**
 * Regressão visual (#165): config própria, separada do e2e de fluxo.
 *
 * O snapshot depende do ambiente inteiro — navegador, fonte, fuso — então ele
 * roda sozinho, com o fuso fixo e o mesmo servidor de demonstração do e2e. O
 * baseline é comparado pixel a pixel; atualizar é comando explícito:
 *
 *   npm run test:visual:atualizar
 *
 * Nunca no CI: baseline que se atualiza sozinho não guarda regressão nenhuma.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: /visual\.spec\.ts/,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // `MB_MOCKS_AGORA` prega o "agora" dos dados de demonstração no mesmo
    // instante do relógio do navegador: o dado nasce no servidor, não na tela.
    command: `VITE_MOCKS=1 MB_MOCKS_AGORA=${INSTANTE_DO_SNAPSHOT} npx vite --port 4173 --strictPort`,
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
