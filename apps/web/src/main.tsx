import React, { Suspense } from "react";
import ReactDOM from "react-dom/client";
import { ToastProvider, logoPreto } from "@monitorboard/ui-kit";
import App from "./App";
import { CartoesVariacoes, CartoesVariacoes2, UiCatalog } from "./casca/superficies";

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
  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <ToastProvider>
      <Suspense fallback={null}>
        {variacoes2 ? <CartoesVariacoes2 somente={Number(window.location.hash.split("/")[2]) || undefined} /> : variacoes ? <CartoesVariacoes /> : catalogo ? <UiCatalog /> : <App />}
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
