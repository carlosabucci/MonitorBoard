/**
 * Número que conta ao entrar em cena (#52).
 *
 * A contagem depende de `IntersectionObserver`, que não existe no jsdom. O
 * contrato que importa aqui é o do ambiente sem animação: o valor final
 * aparece de cara, nunca um zero parado.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CartaoNumero } from "@monitorboard/ui-kit";

describe("CartaoNumero com contagem de entrada", () => {
  it("mostra o número final direto quando não dá para animar", () => {
    render(<CartaoNumero titulo="Tarefas abertas" valor="12" variacao="sem-faisca" />);
    expect(screen.getByText("12")).toBeTruthy();
  });

  it("valor formatado entra como está", () => {
    render(<CartaoNumero titulo="Receita" valor="R$ 1,2 mil" variacao="sem-faisca" />);
    expect(screen.getByText("R$ 1,2 mil")).toBeTruthy();
  });

  it("traço sem número entra como está", () => {
    render(<CartaoNumero titulo="Ocupação" valor="—" variacao="sem-faisca" />);
    expect(screen.getByText("—")).toBeTruthy();
  });
});
