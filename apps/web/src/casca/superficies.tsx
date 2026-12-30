import { lazy } from "react";

/**
 * Superfícies de revisão do kit (`#/ui`, `#/variacoes-cartao`), carregadas sob
 * demanda.
 *
 * Elas importam todas as telas, então estáticas no `main.tsx` puxariam as 16
 * telas para o pacote inicial e o carregamento preguiçoso do app não valeria
 * nada (#39). Ficam neste módulo, e não na entrada: o `main.tsx` monta a raiz,
 * e componente criado dentro de um arquivo que não exporta componente quebra a
 * regra de fast refresh (`react-refresh/only-export-components`).
 */
export const UiCatalog = lazy(() => import("../UiCatalog").then((m) => ({ default: m.UiCatalog })));
export const CartoesVariacoes = lazy(() =>
  import("../CartoesVariacoes").then((m) => ({ default: m.CartoesVariacoes })),
);
export const CartoesVariacoes2 = lazy(() =>
  import("../CartoesVariacoes2").then((m) => ({ default: m.CartoesVariacoes2 })),
);
