import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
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

  it("a altura vem por variante: padrão, alta e sm", () => {
    const { container, unmount } = render(<Field rotulo="Nome" />);
    expect(container.querySelector(".mb-field")?.className).toContain("mb-field--padrao");
    unmount();

    const alto = render(<Field rotulo="Nome" tamanho="alto" />);
    expect(alto.container.querySelector(".mb-field")?.className).toContain("mb-field--alto");
    alto.unmount();

    const sm = render(<Field rotulo="Buscar" tamanho="sm" rotuloOculto />);
    expect(sm.container.querySelector(".mb-field")?.className).toContain("mb-field--sm");
  });

  it("somente leitura não é editável e não é anunciado como tal", async () => {
    render(<Field rotulo="Responsável" defaultValue="Marina" readOnly />);
    const campo = screen.getByLabelText("Responsável");
    expect(campo).toHaveAttribute("readonly");
    await userEvent.type(campo, "x");
    expect(campo).toHaveValue("Marina");
    expect(campo.closest(".mb-field")?.className).toContain("mb-field--somente-leitura");
  });

  it("desabilitado não aceita digitação", async () => {
    render(<Field rotulo="E-mail" disabled />);
    const campo = screen.getByLabelText("E-mail");
    expect(campo).toBeDisabled();
    await userEvent.type(campo, "a@b.com");
    expect(campo).toHaveValue("");
  });

  it("o erro é texto, não só cor: a mensagem aparece e descreve o campo", () => {
    render(<Field rotulo="Senha" erro="Mínimo de 8 caracteres" />);
    const campo = screen.getByLabelText("Senha");
    expect(campo).toHaveAttribute("aria-invalid", "true");
    expect(campo).toHaveAccessibleDescription("Mínimo de 8 caracteres");
  });

  it.each([
    ["normal", {}],
    ["erro", { erro: "Campo obrigatório" }],
    ["desabilitado", { disabled: true }],
    ["somente leitura", { readOnly: true }],
    ["obrigatório", { obrigatorio: true }],
  ] as const)("sem violação séria de axe no estado %s", async (_nome, props) => {
    const { container } = render(<Field rotulo="Nome" {...props} />);
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
  });
});
