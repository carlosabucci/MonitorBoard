import path from "node:path";
import type { IncomingMessage } from "node:http";
import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";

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
      alias: {
        // O ui-kit é consumido direto da fonte: sem build intermediário, sem
        // pacote publicado. Quem edita o kit vê a mudança no app na hora.
        "@monitorboard/ui-kit": path.resolve(__dirname, "../../packages/ui-kit/src/index.ts"),
        // O transporte da API também é consumido da fonte (ADR 0004/0009): sem
        // build intermediário, a mudança no pacote aparece no app na hora.
        "@monitorboard/api-client": path.resolve(__dirname, "../../packages/api-client/src/index.ts"),
        // O dicionário é pacote (ADR 0009): o app consome da fonte, como o kit.
        "@monitorboard/i18n": path.resolve(__dirname, "../../packages/i18n/src/index.ts"),
        // Mesma ideia para os dados de demonstração: `npm run dev:mock` importa
        // `@monitorboard/mocks/browser` direto da fonte. Sem o alias o Vite
        // devolvia o index.html no lugar do módulo e o app abria em branco.
        // Um alias por subcaminho: o alias do pacote casa por prefixo e
        // transformaria `mocks/server` em `index.ts/server`.
        "@monitorboard/mocks/browser": path.resolve(__dirname, "../../packages/mocks/src/browser.ts"),
        "@monitorboard/mocks/server": path.resolve(__dirname, "../../packages/mocks/src/server.ts"),
        "@monitorboard/mocks/handlers": path.resolve(__dirname, "../../packages/mocks/src/handlers.ts"),
        "@monitorboard/mocks": path.resolve(__dirname, "../../packages/mocks/src/index.ts"),
        // Os testes moram ao lado dos componentes, em packages/ui-kit/src, e
        // esse pacote não tem node_modules próprio: as libs de teste são
        // resolvidas aqui, no projeto do app, que é quem as instala.
        "@testing-library/react": path.resolve(__dirname, "node_modules/@testing-library/react"),
        "@testing-library/user-event": path.resolve(__dirname, "node_modules/@testing-library/user-event"),
        "@testing-library/jest-dom": path.resolve(__dirname, "node_modules/@testing-library/jest-dom"),
        "axe-core": path.resolve(__dirname, "node_modules/axe-core"),
        "@monitorboard/a11y": path.resolve(__dirname, "../../packages/a11y/src/index.ts"),
        // O msw é instalado aqui, no projeto do app: o pacote de mocks não tem
        // node_modules próprio.
        "msw/node": path.resolve(__dirname, "node_modules/msw/lib/node/index.mjs"),
        "msw/browser": path.resolve(__dirname, "node_modules/msw/lib/browser/index.mjs"),
        "msw": path.resolve(__dirname, "node_modules/msw"),
      },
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

      // Gate de cobertura da #168, na rampa. O alvo é 60%; o app mede 32,54%
      // de linhas, 53,27% de funções e 81,91% de branches hoje. Piso acima do
      // medido só deixa a fila vermelha, então o piso é o medido (um ponto
      // abaixo, para a diferença de máquina do CI não derrubar o job) e sobe
      // junto com o teste. Mesma regra da rampa do Biome (#219).
      //
      // `branches` caiu de 80 para 61 no vitest 5: o provider v8 passou a
      // contar ramo de outra forma (medido 61,77% no CI, com os mesmos testes
      // que davam 81,91% no vitest 3). Não é cobertura perdida, é contagem
      // diferente — e o piso acompanha o medido, como manda a rampa.
      //
      // A #790 devolve o piso por teste, um degrau por vez: a primeira leva
      // (exportar, renovação de token, caminho do arquivo e `normalizeTask`)
      // levou o medido de 62,84% para 66,13%, então o piso sobe de 61 para 65.
      // O alvo continua 80.
      coverage: {
        thresholds: {
          lines: 31,
          statements: 31,
          functions: 52,
          branches: 65,
        },
      },
    },

    server: {
      port: process.env.PORT ? parseInt(process.env.PORT) : 1573,
      strictPort: false,
      host: "0.0.0.0",

      fs: {
        // O app mora em apps/desktop e o kit em packages/: o servidor de dev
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

      watch: {
        ignored: ["**/src-tauri/**"],
      },
    },
  };
});
