import { fileURLToPath } from "node:url";
import { mergeConfig } from "vite";
import type { StorybookConfig } from "@storybook/react-vite";
// Os mesmos aliases do app, de `vite.alias.ts`: uma lista só. O import leva a
// extensão porque o Storybook carrega esta config como ESM nativo.
import { alias } from "../vite.alias.ts";

/**
 * Storybook do ui-kit (#830).
 *
 * O kit é consumido da fonte (ADR 0004), então o Storybook não constrói pacote
 * nenhum: ele lê `packages/ui-kit/src` como o app lê. As stories moram ao lado
 * do componente, na mesma pasta do teste — a regra de casa do repositório.
 *
 * Os aliases e o `define` vêm do `vite.config.ts` do app, importado aqui: uma
 * segunda lista de aliases seria a primeira coisa a divergir.
 */
const config: StorybookConfig = {
  stories: ["../../../packages/ui-kit/src/**/*.stories.@(ts|tsx)"],
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y"],
  framework: { name: "@storybook/react-vite", options: {} },
  core: { disableTelemetry: true },
  viteFinal(vite) {
    return mergeConfig(vite, {
      resolve: { alias },
      // A base da API é resolvida em tempo de build pelo Vite do app; na story
      // nenhuma chamada sai, então o valor de desenvolvimento basta.
      define: { __API_BASE__: JSON.stringify("/api") },
      server: {
        // As stories moram fora de `apps/web`: o servidor de dev precisa
        // alcançar a raiz do repositório, como o Vite do app já faz.
        fs: { allow: [fileURLToPath(new URL("../../..", import.meta.url))] },
      },
    });
  },
};

export default config;
