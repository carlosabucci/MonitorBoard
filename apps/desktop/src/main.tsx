import React, { Suspense, lazy } from "react";
import ReactDOM from "react-dom/client";
import App from "./App";

// As superfícies de revisão do kit (`#/ui`, `#/variacoes-cartao`) importam
// todas as telas. Carregadas de forma estática aqui, elas puxariam as 16 telas
// para o pacote inicial e o carregamento preguiçoso do app não valeria nada
// (#39). Por isso cada uma só é buscada quando a rota pede.
const UiCatalog = lazy(() => import("./UiCatalog").then((m) => ({ default: m.UiCatalog })));
const CartoesVariacoes = lazy(() => import("./CartoesVariacoes").then((m) => ({ default: m.CartoesVariacoes })));
const CartoesVariacoes2 = lazy(() => import("./CartoesVariacoes2").then((m) => ({ default: m.CartoesVariacoes2 })));

// O catálogo do ui-kit vive em `#/ui`, fora do fluxo do produto: serve para
// revisar primitivo e estado sem precisar entrar em cada tela.
const catalogo = window.location.hash.startsWith("#/ui");
const variacoes2 = window.location.hash.startsWith("#/variacoes-cartao-2");
const variacoes = window.location.hash.startsWith("#/variacoes-cartao");

/**
 * Com `VITE_MOCKS=1` (script `npm run dev:mock`) o app sobe com os dados de
 * demonstração de `packages/mocks` no lugar da API. O worker tem que estar
 * ativo antes do primeiro fetch, então o render espera ele subir.
 */
async function iniciar() {
  if (import.meta.env.DEV && import.meta.env.VITE_MOCKS === "1") {
    const { worker } = await import("@monitorboard/mocks/browser");
    await worker.start({ onUnhandledRequest: "bypass", quiet: true });
  }

  ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
      <Suspense fallback={null}>
        {variacoes2 ? <CartoesVariacoes2 somente={Number(window.location.hash.split("/")[2]) || undefined} /> : variacoes ? <CartoesVariacoes /> : catalogo ? <UiCatalog /> : <App />}
      </Suspense>
    </React.StrictMode>,
  );
}

void iniciar();
