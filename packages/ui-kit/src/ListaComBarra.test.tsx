/**
 * A lista nasceu com `%` fixo. Nas listas que mostram contagem ("Mais votados",
 * com 12 votos) o sufixo precisa ser vazio, senão o número vira "12%".
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ListaComBarra } from "./ListaComBarra";

describe("ListaComBarra", () => {
  it("sem sufixo, o número sai em porcentagem", () => {
    render(<ListaComBarra itens={[{ nome: "Carga", pct: 40 }]} />);

    expect(screen.getByText("40%")).toBeInTheDocument();
  });

  it("com sufixo vazio, o número sai sozinho", () => {
    render(<ListaComBarra itens={[{ nome: "Votos", pct: 100, legenda: "12" }]} sufixo="" />);

    expect(screen.getByText("100")).toBeInTheDocument();
    expect(screen.queryByText("100%")).not.toBeInTheDocument();
  });
});
