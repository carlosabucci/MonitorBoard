/**
 * O "Nova vaga" da Contratação existia e não fazia nada (#800). O formulário
 * tem de abrir, exigir o que a API exige (título e departamento) e entregar os
 * campos para quem grava — sem inventar campo que a API não guarda.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NovaVagaModal } from "./nova-vaga-modal";

describe("NovaVagaModal", () => {
  it("abre com os campos que a API grava", () => {
    render(<NovaVagaModal aberto aoFechar={() => undefined} aoCriar={() => undefined} />);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Título da vaga")).toBeInTheDocument();
    expect(screen.getByLabelText("Departamento")).toBeInTheDocument();
    expect(screen.getByLabelText("Urgência")).toBeInTheDocument();
    expect(screen.getByLabelText("Prazo")).toBeInTheDocument();
  });

  it("sem título e sem departamento, não cria e diz os dois motivos", async () => {
    const criar = vi.fn();
    render(<NovaVagaModal aberto aoFechar={() => undefined} aoCriar={criar} />);

    await userEvent.click(screen.getByRole("button", { name: "Criar vaga" }));

    expect(criar).not.toHaveBeenCalled();
    expect(screen.getByText("Informe o título da vaga.")).toBeInTheDocument();
    expect(screen.getByText("Informe o departamento.")).toBeInTheDocument();
  });

  it("com título e departamento, entrega os campos e fecha", async () => {
    const criar = vi.fn();
    const fechar = vi.fn();
    render(<NovaVagaModal aberto aoFechar={fechar} aoCriar={criar} />);

    await userEvent.type(screen.getByLabelText("Título da vaga"), "Backend júnior (Rust)");
    await userEvent.type(screen.getByLabelText("Departamento"), "Engenharia");
    await userEvent.selectOptions(screen.getByLabelText("Urgência"), "alta");
    await userEvent.click(screen.getByRole("button", { name: "Criar vaga" }));

    expect(criar).toHaveBeenCalledWith({
      titulo: "Backend júnior (Rust)",
      departamento: "Engenharia",
      urgencia: "alta",
      prazo: undefined,
    });
    expect(fechar).toHaveBeenCalled();
  });

  it("quando a gravação falha, o formulário fica aberto com o erro", async () => {
    const criar = vi.fn().mockRejectedValue(new Error("sem rede"));
    const fechar = vi.fn();
    render(<NovaVagaModal aberto aoFechar={fechar} aoCriar={criar} />);

    await userEvent.type(screen.getByLabelText("Título da vaga"), "QA (automação)");
    await userEvent.type(screen.getByLabelText("Departamento"), "Qualidade");
    await userEvent.click(screen.getByRole("button", { name: "Criar vaga" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível criar a vaga.");
    expect(fechar).not.toHaveBeenCalled();
    // O que a pessoa digitou continua ali: ela tenta de novo sem redigitar.
    expect(screen.getByLabelText("Título da vaga")).toHaveValue("QA (automação)");
  });
});
