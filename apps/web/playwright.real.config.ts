import { defineConfig, devices } from "@playwright/test";

/**
 * E2E do login de verdade (#163).
 *
 * Diferente do `playwright.config.ts`, aqui **nada é de demonstração**: quem
 * responde `/api/v1` é a API Nest de verdade, sobre um Postgres semeado pelo
 * mesmo seed do contrato. É o único jeito de pegar integração quebrada entre o
 * formulário de entrada, o guarda de sessão e o banco — o modo de demonstração
 * abre autenticado e nunca exercita o login.
 *
 * Duas larguras porque o app muda de arranjo (a barra lateral recolhe): 1280 e
 * 1600, como pede a issue.
 *
 * Como rodar:
 *
 *   npm --prefix server/nest-api run build
 *   npm --prefix apps/web run test:e2e:real
 *
 * O banco e o seed ficam por conta de quem chama (o job do CI faz isso no
 * serviço de Postgres). As credenciais vêm do ambiente, nunca do código.
 */

const API = "http://127.0.0.1:3000";
const APP = "http://127.0.0.1:4174";

export default defineConfig({
  testDir: "./e2e",
  testMatch: /login-real\.spec\.ts/,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  // Falha é falha: repetir esconde justamente a instabilidade que a issue quer
  // enxergar. O trace fica guardado para explicar o que aconteceu.
  retries: 0,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: APP,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "1280", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "1600", use: { ...devices["Desktop Chrome"], viewport: { width: 1600, height: 900 } } },
  ],
  webServer: [
    {
      // O `nest build` põe o entrypoint em `dist/main.js` quando compila só
      // `src`, e em `dist/src/main.js` quando o `prisma/seed.ts` entra no
      // programa (o `rootDir` passa a ser a raiz) — é o caso deste repositório,
      // e é por isso que o `start:prod` (`node dist/main`) não serve aqui.
      // O build é feito antes por quem chama: `npm --prefix server/nest-api run build`.
      command:
        "sh -c 'cd ../../server/nest-api && if [ -f dist/src/main.js ]; then node dist/src/main.js; else node dist/main.js; fi'",
      url: `${API}/api/v1/health/live`,
      timeout: 120_000,
      reuseExistingServer: !process.env.CI,
      env: {
        ...process.env,
        // O navegador chega pela origem do Vite; sem ela no CORS a chamada é
        // recusada antes de qualquer asserção.
        ALLOW_SERVERS: `${APP},http://localhost:4174`,
      } as Record<string, string>,
    },
    {
      // Vite em modo dev: é ele que aponta o app para `http://localhost:3000`
      // (`src/platform/http.ts`). Com `VITE_MOCKS=1` quem responderia seria o
      // próprio dev server, e o login não existiria.
      command: "npx vite --port 4174 --strictPort",
      url: APP,
      timeout: 120_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
