import React, { Suspense } from "react";
import ReactDOM from "react-dom/client";
import { ToastProvider, logoPreto } from "@monitorboard/ui-kit";
import App from "./App";
import { carregarIdioma } from "@monitorboard/i18n";
import { idiomaSalvo } from "./platform/preferencias-locais";

// O catálogo do ui-kit vive em `#/ui`, fora do fluxo do produto: serve para
// revisar primitivo e estado sem precisar entrar em cada tela.
const catalogo = window.location.hash.startsWith("#/ui");
const variacoes2 = window.location.hash.startsWith("#/variacoes-cartao-2");
const variacoes = window.location.hash.startsWith("#/variacoes-cartao");

/**
 * Com `VITE_MOCKS=1` (script `npm run dev:mock`) o app sobe com os dados de
 * demonstração de `packages/mocks` no lugar da API. Quem responde `/api` é o
 * próprio dev server (plugin `apiDeDemonstracao` no vite.config), não o worker
 * do MSW no navegador: assim o app abre em qualquer navegador, inclusive nos
 * que travam no `worker.start()`, e não há espera antes do primeiro render.
 */
async function iniciar() {
  /**
   * As superfícies de revisão do kit (`#/ui`, `#/variacoes-cartao`) são de
   * desenvolvimento, não do produto: em produção elas não entram no pacote.
   * `import.meta.env.DEV` vira `false` no build, e o Rollup descarta o import
   * dinâmico inteiro junto com as telas de revisão — eram 34 kB que ninguém
   * abre no app publicado e que empurravam o bundle para cima da meta (#831).
   */
  const superficies = import.meta.env.DEV ? await import("./casca/superficies") : undefined;

  /**
   * O dicionário do idioma salvo entra antes do primeiro render (#1035): só o
   * português vem embutido, inglês e espanhol são arquivos separados. Se o
   * download falhar, o app abre em português — texto de verdade, nunca a chave
   * crua — e a troca pode ser tentada de novo em Configurações.
   */
  await carregarIdioma(idiomaSalvo());

  const revisao = superficies
    ? variacoes2
      ? <superficies.CartoesVariacoes2 somente={Number(window.location.hash.split("/")[2]) || undefined} />
      : variacoes
        ? <superficies.CartoesVariacoes />
        : catalogo
          ? <superficies.UiCatalog />
          : null
    : null;

  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <ToastProvider>
      <Suspense fallback={null}>
        {revisao ?? <App />}
      </Suspense>
      </ToastProvider>
    </React.StrictMode>,
  );
}

// O favicon é a marca do kit, não um arquivo em `public/`: a URL vem do import,
// então o build já leva o PNG com hash e o `public/` fica vazio.
const favicon = document.createElement("link");
favicon.rel = "icon";
favicon.type = "image/png";
favicon.href = logoPreto;
document.head.appendChild(favicon);

void iniciar();
