import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Select } from "./Select";

const PAISES = [
  { valor: "BR", rotulo: "Brasil" },
  { valor: "US", rotulo: "Estados Unidos" },
];

describe("Select", () => {
  it("liga o rótulo ao campo e troca o valor escolhido", async () => {
    render(<Select rotulo="País" opcoes={PAISES} vazio="Escolha o país" />);
    const campo = screen.getByLabelText(/País/);
    expect(campo).toHaveValue("");
    await userEvent.selectOptions(campo, "US");
    expect(campo).toHaveValue("US");
  });

  it("a opção vazia aparece primeiro, para o campo obrigatório não nascer preenchido", () => {
    render(<Select rotulo="País" opcoes={PAISES} vazio="Escolha o país" />);
    const opcoes = screen.getAllByRole("option");
    expect(opcoes[0]).toHaveTextContent("Escolha o país");
    expect(opcoes).toHaveLength(3);
  });

  it("o erro substitui a dica, marca aria-invalid e é anunciado", () => {
    render(<Select rotulo="Contrato" opcoes={PAISES} dica="Depende do país" erro="Escolha o contrato" />);
    const campo = screen.getByLabelText(/Contrato/);
    expect(campo).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Escolha o contrato");
    expect(screen.queryByText("Depende do país")).not.toBeInTheDocument();
  });

  it("obrigatório é anunciado por aria-required", () => {
    render(<Select rotulo="País" opcoes={PAISES} obrigatorio />);
    expect(screen.getByLabelText(/País/)).toHaveAttribute("aria-required", "true");
  });

  it("desabilitado não abre a lista e usa a moldura apagada", () => {
    const { container } = render(<Select rotulo="País" opcoes={PAISES} disabled />);
    expect(screen.getByLabelText(/País/)).toBeDisabled();
    expect(container.querySelector(".mb-field")?.className).toContain("mb-field--desabilitado");
  });
});
