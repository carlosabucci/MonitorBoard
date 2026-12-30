import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Os aliases do app, num lugar só.
 *
 * Ficam fora do `vite.config.ts` porque o Storybook (#830) também precisa
 * deles: uma segunda lista seria a primeira coisa a divergir. Este arquivo não
 * usa `__dirname` de propósito — o Storybook carrega a config como ESM, e ali
 * `__dirname` não existe.
 */
const AQUI = path.dirname(fileURLToPath(import.meta.url));

export const alias = {
  // O ui-kit é consumido direto da fonte: sem build intermediário, sem pacote
  // publicado. Quem edita o kit vê a mudança no app na hora.
  "@monitorboard/ui-kit": path.resolve(AQUI, "../../packages/ui-kit/src/index.ts"),
  // O transporte da API também é consumido da fonte (ADR 0004/0009).
  "@monitorboard/api-client": path.resolve(AQUI, "../../packages/api-client/src/index.ts"),
  // O dicionário é pacote (ADR 0009): o app consome da fonte, como o kit.
  "@monitorboard/i18n": path.resolve(AQUI, "../../packages/i18n/src/index.ts"),
  // Dados de demonstração: um alias por subcaminho, porque o alias do pacote
  // casa por prefixo e transformaria `mocks/server` em `index.ts/server`.
  "@monitorboard/mocks/browser": path.resolve(AQUI, "../../packages/mocks/src/browser.ts"),
  "@monitorboard/mocks/server": path.resolve(AQUI, "../../packages/mocks/src/server.ts"),
  "@monitorboard/mocks/handlers": path.resolve(AQUI, "../../packages/mocks/src/handlers.ts"),
  "@monitorboard/mocks": path.resolve(AQUI, "../../packages/mocks/src/index.ts"),
  // Os testes moram ao lado dos componentes, em packages/ui-kit/src, e esse
  // pacote não tem node_modules próprio: as libs de teste são resolvidas aqui.
  "@testing-library/react": path.resolve(AQUI, "node_modules/@testing-library/react"),
  "@testing-library/user-event": path.resolve(AQUI, "node_modules/@testing-library/user-event"),
  "@testing-library/jest-dom": path.resolve(AQUI, "node_modules/@testing-library/jest-dom"),
  "axe-core": path.resolve(AQUI, "node_modules/axe-core"),
  "@monitorboard/a11y": path.resolve(AQUI, "../../packages/a11y/src/index.ts"),
  // O msw é instalado aqui, no projeto do app.
  "msw/node": path.resolve(AQUI, "node_modules/msw/lib/node/index.mjs"),
  "msw/browser": path.resolve(AQUI, "node_modules/msw/lib/browser/index.mjs"),
  "msw": path.resolve(AQUI, "node_modules/msw"),
};
