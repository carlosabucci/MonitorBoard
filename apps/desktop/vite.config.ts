import path from "node:path";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig(async () => {
  const isDev = process.env.NODE_ENV !== "production";

  return {
    plugins: [react()],

    resolve: {
      alias: {
        // O ui-kit é consumido direto da fonte: sem build intermediário, sem
        // pacote publicado. Quem edita o kit vê a mudança no app na hora.
        "@monitorboard/ui-kit": path.resolve(__dirname, "../../packages/ui-kit/src/index.ts"),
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
        // O pacote de mocks também não tem node_modules próprio; o msw é
        // instalado aqui. As entradas mais específicas vêm antes.
        "@monitorboard/mocks/browser": path.resolve(__dirname, "../../packages/mocks/src/browser.ts"),
        "@monitorboard/mocks/server": path.resolve(__dirname, "../../packages/mocks/src/server.ts"),
        "@monitorboard/mocks": path.resolve(__dirname, "../../packages/mocks/src/index.ts"),
        "@monitorboard/a11y": path.resolve(__dirname, "../../packages/a11y/src/index.ts"),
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
      ],
      restoreMocks: true,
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
