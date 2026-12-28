import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { UiCatalog } from "./UiCatalog";

// O catálogo do ui-kit vive em `#/ui`, fora do fluxo do produto: serve para
// revisar primitivo e estado sem precisar entrar em cada tela.
const catalogo = window.location.hash.startsWith("#/ui");

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    {catalogo ? <UiCatalog /> : <App />}
  </React.StrictMode>,
);
