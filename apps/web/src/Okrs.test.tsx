/**
 * Estado de erro da tela de OKR (#169).
 *
 * A regra: o cabeçalho fica e o aviso entra no lugar do conteúdo. Antes a tela
 * inteira era trocada pelo aviso, e quem perdia a busca perdia também o título,
 * o filtro de trimestre e o menu de ações.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { ToastProvider } from "@monitorboard/ui-kit";
import { describe, expect, it } from "vitest";
import { texto } from "@monitorboard/i18n";
import { Okrs } from "./Okrs";

describe("Okrs — falha sem dado", () => {
  it("mantém o cabeçalho e põe o aviso no lugar dos objetivos", () => {
    render(<ToastProvider><Okrs objetivos={[]} falha aoTentarDeNovo={() => undefined} /></ToastProvider>);

    expect(screen.getByRole("heading", { name: texto("okrs.titulo") })).toBeInTheDocument();
    expect(screen.getByText(texto("comum.telaIndisponivel"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: texto("comum.tentarDeNovo") })).toBeInTheDocument();
  });
});
