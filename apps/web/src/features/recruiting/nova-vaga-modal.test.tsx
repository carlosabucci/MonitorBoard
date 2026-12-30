/**
 * O "Nova vaga" da Contratação existia e não fazia nada (#800). O formulário
 * tem de abrir, exigir o que a API exige e entregar os campos para quem grava —
 * sem inventar campo que a API não guarda.
 *
 * A #952 acrescentou link, país, região, contrato do país e remuneração. O que
 * os testes guardam aqui: o contrato oferecido é o do país escolhido (`clt` não
 * aparece para os Estados Unidos), e valor sem moeda ou sem período não passa,
 * porque a API recusa e a tela não deve descobrir isso no envio.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NovaVagaModal } from "./nova-vaga-modal";

const abrir = (aoCriar: () => void = () => undefined, aoFechar: () => void = () => undefined) =>
  render(<NovaVagaModal aberto aoFechar={aoFechar} aoCriar={aoCriar} />);

/** O que a vaga precisa ter para o envio passar: título, departamento, país e contrato. */
const preencherObrigatorios = async () => {
  await userEvent.type(screen.getByLabelText("Título da vaga"), "Backend júnior (Rust)");
  await userEvent.type(screen.getByLabelText("Departamento"), "Engenharia");
  await userEvent.selectOptions(screen.getByLabelText(/País/), "BR");
  await userEvent.selectOptions(screen.getByLabelText(/Tipo de contrato/), "clt");
};

describe("NovaVagaModal", () => {
  it("abre com os campos que a API grava", () => {
    abrir();

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Título da vaga")).toBeInTheDocument();
    expect(screen.getByLabelText("Departamento")).toBeInTheDocument();
    expect(screen.getByLabelText("Urgência")).toBeInTheDocument();
    expect(screen.getByLabelText("Prazo")).toBeInTheDocument();
    expect(screen.getByLabelText("Link da vaga")).toBeInTheDocument();
    expect(screen.getByLabelText(/País/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Região/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Tipo de contrato/)).toBeInTheDocument();
    expect(screen.getByLabelText("Remuneração")).toBeInTheDocument();
    expect(screen.getByLabelText("Até")).toBeInTheDocument();
    expect(screen.getByLabelText("Moeda")).toBeInTheDocument();
    expect(screen.getByLabelText(/Período/)).toBeInTheDocument();
  });

  it("sem título e sem departamento, não cria e diz os dois motivos", async () => {
    const criar = vi.fn();
    abrir(criar);

    await userEvent.click(screen.getByRole("button", { name: "Criar vaga" }));

    expect(criar).not.toHaveBeenCalled();
    expect(screen.getByText("Informe o título da vaga.")).toBeInTheDocument();
    expect(screen.getByText("Informe o departamento.")).toBeInTheDocument();
  });

  it("sem país, o contrato espera: o campo fica desabilitado e a criação não passa", async () => {
    const criar = vi.fn();
    abrir(criar);

    expect(screen.getByLabelText(/Tipo de contrato/)).toBeDisabled();

    await userEvent.type(screen.getByLabelText("Título da vaga"), "Designer");
    await userEvent.type(screen.getByLabelText("Departamento"), "Produto");
    await userEvent.click(screen.getByRole("button", { name: "Criar vaga" }));

    expect(criar).not.toHaveBeenCalled();
    expect(screen.getByText("Escolha o país.")).toBeInTheDocument();
  });

  it("o contrato oferecido é o do país escolhido", async () => {
    abrir();

    await userEvent.selectOptions(screen.getByLabelText(/País/), "BR");
    expect(screen.getByRole("option", { name: "CLT" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "W-2" })).not.toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText(/País/), "US");
    expect(screen.getByRole("option", { name: "W-2" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "CLT" })).not.toBeInTheDocument();
  });

  it("trocar de país limpa o contrato escolhido, que pode não existir no novo país", async () => {
    abrir();

    await userEvent.selectOptions(screen.getByLabelText(/País/), "BR");
    await userEvent.selectOptions(screen.getByLabelText(/Tipo de contrato/), "clt");
    expect(screen.getByLabelText(/Tipo de contrato/)).toHaveValue("clt");

    await userEvent.selectOptions(screen.getByLabelText(/País/), "US");
    expect(screen.getByLabelText(/Tipo de contrato/)).toHaveValue("");
  });

  it("a moeda vem sugerida pelo país e continua editável", async () => {
    abrir();

    await userEvent.selectOptions(screen.getByLabelText(/País/), "BR");
    expect(screen.getByLabelText("Moeda")).toHaveValue("BRL");

    await userEvent.selectOptions(screen.getByLabelText("Moeda"), "USD");
    expect(screen.getByLabelText("Moeda")).toHaveValue("USD");
  });

  it("com os campos preenchidos, entrega tudo e fecha", async () => {
    const criar = vi.fn();
    const fechar = vi.fn();
    abrir(criar, fechar);

    await preencherObrigatorios();
    await userEvent.selectOptions(screen.getByLabelText("Urgência"), "alta");
    await userEvent.type(screen.getByLabelText("Link da vaga"), "https://linkedin.com/jobs/123");
    await userEvent.type(screen.getByLabelText(/Região/), "SP");
    await userEvent.type(screen.getByLabelText("Remuneração"), "5000");
    await userEvent.type(screen.getByLabelText("Até"), "7000");
    await userEvent.selectOptions(screen.getByLabelText(/Período/), "mes");
    await userEvent.click(screen.getByRole("button", { name: "Criar vaga" }));

    expect(criar).toHaveBeenCalledWith({
      titulo: "Backend júnior (Rust)",
      departamento: "Engenharia",
      urgencia: "alta",
      prazo: undefined,
      linkVaga: "https://linkedin.com/jobs/123",
      pais: "BR",
      regiao: "SP",
      tipoContrato: "clt",
      remuneracaoMin: 5000,
      remuneracaoMax: 7000,
      moeda: "BRL",
      periodoRemuneracao: "mes",
    });
    expect(fechar).toHaveBeenCalled();
  });

  it("link que não é http(s) é recusado antes do envio", async () => {
    const criar = vi.fn();
    abrir(criar);

    await preencherObrigatorios();
    await userEvent.type(screen.getByLabelText("Link da vaga"), "linkedin.com/jobs");
    await userEvent.click(screen.getByRole("button", { name: "Criar vaga" }));

    expect(criar).not.toHaveBeenCalled();
    expect(screen.getByText("O link começa com http:// ou https://.")).toBeInTheDocument();
  });

  it("valor sem moeda ou sem período não passa: o número sozinho não diz nada", async () => {
    const criar = vi.fn();
    abrir(criar);

    await preencherObrigatorios();
    await userEvent.selectOptions(screen.getByLabelText("Moeda"), "");
    await userEvent.type(screen.getByLabelText("Remuneração"), "5000");
    await userEvent.click(screen.getByRole("button", { name: "Criar vaga" }));

    expect(criar).not.toHaveBeenCalled();
    expect(screen.getAllByText("Informe a moeda e o período junto do valor.").length).toBeGreaterThan(0);
  });

  it("faixa invertida é recusada", async () => {
    const criar = vi.fn();
    abrir(criar);

    await preencherObrigatorios();
    await userEvent.type(screen.getByLabelText("Remuneração"), "9000");
    await userEvent.type(screen.getByLabelText("Até"), "7000");
    await userEvent.selectOptions(screen.getByLabelText(/Período/), "mes");
    await userEvent.click(screen.getByRole("button", { name: "Criar vaga" }));

    expect(criar).not.toHaveBeenCalled();
    expect(screen.getAllByText("O valor máximo é menor que o mínimo.").length).toBeGreaterThan(0);
  });

  it("quando a gravação falha, o formulário fica aberto com o erro", async () => {
    const criar = vi.fn().mockRejectedValue(new Error("sem rede"));
    const fechar = vi.fn();
    abrir(criar, fechar);

    await preencherObrigatorios();
    await userEvent.click(screen.getByRole("button", { name: "Criar vaga" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível criar a vaga.");
    expect(fechar).not.toHaveBeenCalled();
    // O que a pessoa digitou continua ali: ela tenta de novo sem redigitar.
    expect(screen.getByLabelText("Título da vaga")).toHaveValue("Backend júnior (Rust)");
  });
});

/**
 * Os campos que a #954 acrescentou: modelo de trabalho, cidade, senioridade e
 * requisitos. O que os testes prendem é a regra que a API também aplica — sem
 * cidade, presencial e híbrido não passam — e que a lista de requisitos chega
 * limpa: uma por linha, sem repetido e sem vazio.
 */
describe("NovaVagaModal · modelo, cidade e requisitos (#954)", () => {
  it("presencial sem cidade não cria e diz o motivo", async () => {
    const criar = vi.fn();
    abrir(criar);

    await preencherObrigatorios();
    await userEvent.selectOptions(screen.getByLabelText(/Modelo de trabalho/), "presencial");
    await userEvent.click(screen.getByRole("button", { name: "Criar vaga" }));

    expect(criar).not.toHaveBeenCalled();
    expect(screen.getByText("Presencial e híbrido precisam da cidade.")).toBeInTheDocument();
  });

  it("em remoto a cidade nem aparece, e não é exigida", async () => {
    const criar = vi.fn();
    abrir(criar);

    await preencherObrigatorios();
    await userEvent.selectOptions(screen.getByLabelText(/Modelo de trabalho/), "remoto");
    expect(screen.queryByLabelText(/Cidade/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Criar vaga" }));
    expect(criar).toHaveBeenCalledWith(expect.objectContaining({ modeloTrabalho: "remoto", cidade: undefined }));
  });

  it("presencial com cidade e requisitos entrega os dois limpos", async () => {
    const criar = vi.fn();
    abrir(criar);

    await preencherObrigatorios();
    await userEvent.selectOptions(screen.getByLabelText(/Modelo de trabalho/), "hibrido");
    await userEvent.type(screen.getByLabelText(/Cidade/), "Londrina");
    await userEvent.selectOptions(screen.getByLabelText(/Senioridade/), "pleno");
    // Uma por linha, com repetido e linha em branco no meio.
    await userEvent.type(screen.getByLabelText("Requisitos"), "Rust{enter}Rust{enter}{enter}Postgres");
    await userEvent.click(screen.getByRole("button", { name: "Criar vaga" }));

    expect(criar).toHaveBeenCalledWith(
      expect.objectContaining({
        modeloTrabalho: "hibrido",
        cidade: "Londrina",
        senioridade: "pleno",
        requisitos: ["Rust", "Postgres"],
      }),
    );
  });

  it("mais de 12 requisitos é recusado antes do envio", async () => {
    const criar = vi.fn();
    abrir(criar);

    await preencherObrigatorios();
    const treze = Array.from({ length: 13 }, (_, i) => `Requisito ${i + 1}`).join("\n");
    await userEvent.click(screen.getByLabelText("Requisitos"));
    await userEvent.paste(treze);
    await userEvent.click(screen.getByRole("button", { name: "Criar vaga" }));

    expect(criar).not.toHaveBeenCalled();
    expect(screen.getByText("Até 12 requisitos, 80 caracteres cada.")).toBeInTheDocument();
  });
});
