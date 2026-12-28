import path from "node:path";
import { defineConfig } from "vite";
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
