import type { IncomingMessage } from "node:http";
import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";
import { alias } from "./vite.alias";

/**
 * Modo de demonstração sem service worker.
 *
 * O `dev:mock` usava o worker do MSW no navegador, e o `worker.start()` não
 * resolve em todo ambiente (no Chrome headless daqui ele trava e a janela fica
 * em branco). Aqui quem responde `/api` é o próprio dev server: os mesmos
 * handlers do `@monitorboard/mocks`, executados no processo do Vite. Sem
 * worker, sem registro, e o app abre em qualquer navegador.
 */
/**
 * Atraso opcional para revisar estado de carregamento.
 *
 * Em `dev:mock` os dados de demonstração respondem na hora, então o esqueleto
 * de carregamento existe por milissegundos e não dá para revisar nem fotografar.
 * `VITE_MOCKS_DELAY=4000 npm run dev:mock` segura cada resposta esse tanto de
 * milissegundos. Fora do `dev:mock` a variável não tem efeito.
 */
const ATRASO_MS = Number(process.env.VITE_MOCKS_DELAY ?? 0);

function apiDeDemonstracao(): Plugin {
  return {
    name: "monitorboard-api-demonstracao",
    apply: "serve",
    async configureServer(servidor) {
      // O servidor do pacote de mocks é quem conhece os handlers: usar o
      // `setupServer` daqui evita carregar duas cópias do msw (a do pacote e a
      // do app), que faz os handlers deixarem de casar.
      const { server } = await import("../../packages/mocks/src/server");
      server.listen({ onUnhandledRequest: "bypass" });

      const corpo = (req: IncomingMessage) =>
        new Promise<Buffer>((ok) => {
          const partes: Buffer[] = [];
          req.on("data", (pedaco: Buffer) => partes.push(pedaco));
          req.on("end", () => ok(Buffer.concat(partes)));
        });

      servidor.middlewares.use(async (req, res, proximo) => {
        if (!req.url?.startsWith("/api")) return proximo();

        const semCorpo = req.method === "GET" || req.method === "HEAD" || req.readableEnded;
        const bruto = semCorpo ? Buffer.alloc(0) : await corpo(req);

        // O app pede `/api/...`; os handlers do pacote respondem em `/api/v1/...`.
        // A chamada sai por `fetch` para o próprio processo: quem responde é o
        // `setupServer` do pacote, então handler e msw são a mesma cópia.
        if (ATRASO_MS > 0) await new Promise((r) => setTimeout(r, ATRASO_MS));

        const caminho = req.url.replace(/^\/api(?!\/v1)/, "/api/v1");
        let response: Response;
        try {
          response = await fetch(new URL(caminho, "http://localhost:3000"), {
            method: req.method,
            headers: req.headers as Record<string, string>,
            body: bruto.length > 0 ? bruto : undefined,
          });
        } catch {
          return proximo();
        }

        res.statusCode = response.status;
        response.headers.forEach((valor, chave) => res.setHeader(chave, valor));
        res.end(Buffer.from(await response.arrayBuffer()));
      });
    },
  };
}

export default defineConfig(async () => {
  const isDev = process.env.NODE_ENV !== "production";

  return {
    plugins: [react(), ...(process.env.VITE_MOCKS === "1" ? [apiDeDemonstracao()] : [])],

    resolve: {
      // Os aliases moram em `vite.alias.ts` porque o Storybook também os usa
      // (#830) — uma lista só, sem risco de divergir.
      alias,
    },

    define: {
      // Em dev  → usa o proxy do Vite (/api → onrender.com)
      // Em prod → chama a API diretamente (proxy não existe no build)
      __API_BASE__: JSON.stringify(
        isDev
          ? "/api"
          : "https://monitorboard-api.onrender.com/api"
      ),
    },

    // Testes do ui-kit: os arquivos moram ao lado dos componentes, em
    // packages/ui-kit/src, e rodam no mesmo projeto do app (o kit é consumido
    // da fonte pelo alias acima).
    test: {
      environment: "jsdom",
      setupFiles: ["./vitest.setup.ts"],
      include: [
        "src/**/*.test.{ts,tsx}",
        "../../packages/ui-kit/src/**/*.test.{ts,tsx}",
        "../../packages/mocks/src/**/*.test.ts",
        "../../packages/a11y/src/**/*.test.{ts,tsx}",
        "../../packages/api-client/src/**/*.test.ts",
      ],
      restoreMocks: true,

      // Gate de cobertura da #168, na rampa: o piso anda um ponto abaixo do
      // medido, e cada leva de teste sobe o piso junto. O alvo de 80% é da #790.
      //
      // Medido no CI da main (`App (React + Tauri)`, passo "Testes e cobertura",
      // run da #1074): 77,70% de instruções, 74,82% de ramos, 68,08% de funções
      // e 80,41% de linhas. As quatro levas de teste da #790 (Okrs, AuthScreen,
      // Financeiro e os normalizadores do api.ts) levaram os ramos de 71,05%
      // para 74,82%, e o piso sobe atrás: o que a suíte já garante não pode
      // regredir sem alguém ver.
      //
      // A contagem de ramo mudou no vitest 5. O provider v8 conta ramo de outra
      // forma e o mesmo teste que dava 81,91% passa a dar ~71%, então o piso de
      // ramos nasceu em 61, depois 65, e só agora acompanha o medido.
      //
      // A API não entra neste gate: ela mede 65,63% de linhas, abaixo dos 70%
      // que a issue pede, e número abaixo do alvo vira conversa antes de virar
      // portão.
      coverage: {
        thresholds: {
          lines: 78,
          statements: 75,
          functions: 66,
          branches: 74,
        },
      },
    },

    server: {
      port: process.env.PORT ? parseInt(process.env.PORT) : 1573,
      strictPort: false,
      host: "0.0.0.0",
      // Atrás do Caddy (#835) o app é acessado por `monitorboard.localhost`;
      // sem isso o Vite recusa o Host que não conhece.
      allowedHosts: ["monitorboard.localhost"],

      fs: {
        // A UI mora em apps/web e o kit em packages/: o servidor de dev
        // precisa alcançar a raiz do repositório.
        allow: ["../.."],
      },

      proxy: {
        "/api": {
          target: "https://monitorboard-api.onrender.com",
          changeOrigin: true,
          secure: true,
        },
      },
    },
  };
});
