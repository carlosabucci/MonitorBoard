/**
 * Estado de erro da tela de Comunicados (#169).
 *
 * A regra: o cabeçalho fica e o aviso entra no lugar do conteúdo, como em
 * Tarefas e Projetos. Antes o `EstadoDaTela` trocava a tela inteira e sumiam
 * título, pílulas de estado e o menu de ações.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { ToastProvider } from "@monitorboard/ui-kit";
import { describe, expect, it } from "vitest";
import { texto } from "@monitorboard/i18n";
import { AnnouncementsPage } from "./announcements-page";

describe("AnnouncementsPage — falha sem dado", () => {
  it("mantém o cabeçalho e põe o aviso no lugar dos comunicados", () => {
    render(<ToastProvider><AnnouncementsPage comunicados={[]} falha aoTentarDeNovo={() => undefined} /></ToastProvider>);

    expect(screen.getByRole("heading", { name: texto("comunicados.titulo") })).toBeInTheDocument();
    expect(screen.getByText(texto("comum.telaIndisponivel"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: texto("comum.tentarDeNovo") })).toBeInTheDocument();
  });
});
