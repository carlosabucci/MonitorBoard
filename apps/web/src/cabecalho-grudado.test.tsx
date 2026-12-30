/**
 * Cabeçalho de página grudado (#55).
 *
 * Em jsdom não existe rolagem de verdade (`scrollHeight` é 0), então o que dá
 * para garantir aqui é o contrato do ambiente sem rolagem: o cabeçalho existe,
 * carrega a classe do vidro só quando deve e não quebra sem contêiner rolável.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CabecalhoPagina } from "@monitorboard/ui-kit";

describe("CabecalhoPagina", () => {
  it("parado, é sólido: sem a classe do vidro", () => {
    render(<CabecalhoPagina titulo="Relatórios" subtitulo="últimos 90 dias" />);
    const titulo = screen.getByRole("heading", { name: "Relatórios" });
    const cabecalho = titulo.closest(".mb-cabecalho");
    expect(cabecalho).toBeTruthy();
    expect(cabecalho?.className).not.toContain("mb-cabecalho--grudado");
  });

  it("renderiza sem contêiner rolável, sem quebrar", () => {
    render(
      <div>
        <CabecalhoPagina titulo="Tarefas" />
      </div>
    );
    expect(screen.getByRole("heading", { name: "Tarefas" })).toBeTruthy();
  });
});
