import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Field } from "./Field";

describe("Field", () => {
  it("liga o rótulo ao input e aceita digitação", async () => {
    render(<Field rotulo="Email" />);
    const campo = screen.getByLabelText(/Email/);
    await userEvent.type(campo, "ana@empresa.com");
    expect(campo).toHaveValue("ana@empresa.com");
  });

  it("a dica vira descrição do campo", () => {
    render(<Field rotulo="Senha" dica="Mínimo de 8 caracteres" />);
    const campo = screen.getByLabelText(/Senha/);
    expect(campo).toHaveAccessibleDescription("Mínimo de 8 caracteres");
  });

  it("o erro substitui a dica, marca aria-invalid e é anunciado", () => {
    render(<Field rotulo="Senha" dica="Mínimo de 8 caracteres" erro="Senha curta" />);
    const campo = screen.getByLabelText(/Senha/);
    expect(campo).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Senha curta");
    expect(screen.queryByText("Mínimo de 8 caracteres")).not.toBeInTheDocument();
  });

  it("obrigatório é anunciado por aria-required", () => {
    render(<Field rotulo="Nome" obrigatorio />);
    expect(screen.getByLabelText(/Nome/)).toHaveAttribute("aria-required", "true");
  });

  it("multilinha renderiza textarea", () => {
    render(<Field rotulo="Observações" multilinha />);
    expect(screen.getByLabelText(/Observações/).tagName).toBe("TEXTAREA");
  });
});
