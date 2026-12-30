import { useEffect, type ReactNode } from "react";
import type { Decorator, Preview } from "@storybook/react-vite";
import { ToastProvider } from "@monitorboard/ui-kit";
// Os tokens `--p-*` e os temas moram no CSS do app: sem estes dois imports a
// story abre sem cor nenhuma.
import "../src/App.css";
import "../src/casca.css";

/**
 * Tema do app dentro da story.
 *
 * O app troca de tema por `data-theme` no `<html>` (claro é a ausência do
 * atributo), e os tokens `--p-*` respondem a ele. O decorator faz o mesmo, para
 * a story mostrar exatamente a cor que a tela mostra.
 */
function Tema({ tema, children }: { tema: string; children: ReactNode }) {
  useEffect(() => {
    const raiz = document.documentElement;
    // O app marca os dois atributos: `data-theme` para os tokens `--p-*` e
    // `data-mb-tema` para os tokens `--mb-*` do kit. Só um dos dois deixa
    // metade da tela no tema errado.
    raiz.dataset.theme = tema === "escuro" ? "dark" : "";
    raiz.dataset.mbTema = tema === "escuro" ? "escuro" : "";
    return () => {
      raiz.dataset.theme = "";
      raiz.dataset.mbTema = "";
    };
  }, [tema]);

  return (
    <div
      className="mb-ui"
      style={{
        background: "var(--p-fundo, #f9f9f9)",
        color: "var(--p-texto, #1d1d1f)",
        padding: 24,
        borderRadius: 12,
        minHeight: 120,
      }}
    >
      {children}
    </div>
  );
}

const comTema: Decorator = (Story, contexto) => (
  <Tema tema={String(contexto.globals.tema ?? "claro")}>
    {/* O ToastProvider fica no shell do app; a story precisa dele para as
        stories que abrem toast funcionarem. */}
    <ToastProvider>
      <Story />
    </ToastProvider>
  </Tema>
);

const preview: Preview = {
  decorators: [comTema],
  initialGlobals: { tema: "claro" },
  globalTypes: {
    tema: {
      description: "Tema do app",
      toolbar: {
        icon: "contrast",
        items: [
          { value: "claro", title: "Claro" },
          { value: "escuro", title: "Escuro" },
        ],
        dynamicTitle: true,
      },
    },
  },
  parameters: {
    layout: "padded",
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    docs: { toc: true },
  },
};

export default preview;
