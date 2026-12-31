/**
 * Importação de CSV pela tela (#871).
 *
 * Os quatro arquivos do critério: cabeçalho certo, coluna faltando, linha
 * inválida no meio e duplicata com escolha explícita. A rota é injetada, então
 * o teste prova a conversa da tela — o que é enviado e o que é mostrado — sem
 * depender de rede.
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ImportarModal } from "./importar-modal";
import type { ResultadoDaImportacao } from "../../api";
import type { AlvoDaImportacao } from "./importar-modal";

function arquivoCsv(conteudo: string, nome = "equipe.csv"): File {
  const arquivo = new File([conteudo], nome, { type: "text/csv" });
  if (typeof arquivo.text !== "function") {
    Object.defineProperty(arquivo, "text", { value: async () => conteudo });
  }
  return arquivo;
}

const VAZIO: ResultadoDaImportacao = { criados: 0, atualizados: 0, pulados: 0, erros: [] };

function montar(alvo: "team" | "tasks", resposta: ResultadoDaImportacao = { ...VAZIO, criados: 2 }) {
  const enviar = vi.fn(async (_alvo: AlvoDaImportacao, _corpo: Record<string, unknown>) => resposta);
  render(<ImportarModal aberto alvo={alvo} aoFechar={() => {}} enviar={enviar} />);
  return { enviar };
}

describe("importação de CSV", () => {
  it("cabeçalho certo: mostra a prévia e envia as linhas boas", async () => {
    const usuario = userEvent.setup();
    const { enviar } = montar("team");

    await usuario.upload(
      screen.getByLabelText("Escolher arquivo"),
      arquivoCsv("Nome,E-mail,Área\nAna,ana@exemplo.com,Design\nBruno,bruno@exemplo.com,Engenharia"),
    );

    expect(await screen.findByText("2 de 2 linhas prontas, 0 com problema.")).toBeTruthy();

    await usuario.click(screen.getByRole("button", { name: "Importar" }));

    await waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    expect(enviar).toHaveBeenCalledWith("team", {
      linhas: [
        { nome: "Ana", email: "ana@exemplo.com", dept: "Design" },
        { nome: "Bruno", email: "bruno@exemplo.com", dept: "Engenharia" },
      ],
      modo: "pular",
      convidar: false,
    });
    expect(await screen.findByText("2 criados, 0 atualizados, 0 pulados.")).toBeTruthy();
  });

  it("coluna faltando: pede o mapeamento antes de deixar importar", async () => {
    const usuario = userEvent.setup();
    montar("team");

    await usuario.upload(screen.getByLabelText("Escolher arquivo"), arquivoCsv("Nome\nAna"));

    expect(await screen.findByText(/Falta escolher a coluna de: E-mail/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Importar" })).toBeNull();
  });

  it("linha inválida no meio: só as boas são enviadas, e o relatório diz qual falhou", async () => {
    const usuario = userEvent.setup();
    const { enviar } = montar("team");

    await usuario.upload(
      screen.getByLabelText("Escolher arquivo"),
      arquivoCsv("Nome,E-mail\nAna,ana@exemplo.com\nBruno,bruno-arroba\nCarla,carla@exemplo.com"),
    );

    expect(await screen.findByText("2 de 3 linhas prontas, 1 com problema.")).toBeTruthy();
    expect(screen.getByText("Linha 3: E-mail inválido.")).toBeTruthy();

    await usuario.click(screen.getByRole("button", { name: "Importar" }));

    await waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    const corpo = enviar.mock.calls[0]![1];
    expect(corpo.linhas).toHaveLength(2);
  });

  it("duplicata: a escolha é explícita e vai no corpo", async () => {
    const usuario = userEvent.setup();
    const { enviar } = montar("team");

    await usuario.upload(
      screen.getByLabelText("Escolher arquivo"),
      arquivoCsv("Nome,E-mail\nAna,ana@exemplo.com"),
    );

    await usuario.click(await screen.findByLabelText("Atualizar a que já existe"));
    await usuario.click(screen.getByRole("button", { name: "Importar" }));

    await waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    expect(enviar.mock.calls[0]![1].modo).toBe("atualizar");
  });

  it("equipe: criar convite é opção desligada por padrão", async () => {
    const usuario = userEvent.setup();
    const { enviar } = montar("team", { ...VAZIO, criados: 1, convites: [{ linha: 2, code: "ABCD-1234" }] });

    await usuario.upload(
      screen.getByLabelText("Escolher arquivo"),
      arquivoCsv("Nome,E-mail\nAna,ana@exemplo.com"),
    );

    const convidar = await screen.findByLabelText("Criar convite para cada pessoa nova");
    expect((convidar as HTMLInputElement).checked).toBe(false);

    await usuario.click(convidar);
    await usuario.click(screen.getByRole("button", { name: "Importar" }));

    await waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    expect(enviar.mock.calls[0]![1].convidar).toBe(true);
    expect(await screen.findByText("Linha 2: convite ABCD-1234")).toBeTruthy();
  });

  it("tarefas: prazo fora do formato volta como problema da linha", async () => {
    const usuario = userEvent.setup();
    montar("tasks");

    await usuario.upload(
      screen.getByLabelText("Escolher arquivo"),
      arquivoCsv("Título,Projeto,Prazo\nRevisar contrato,API,31/12/2026"),
    );

    expect(await screen.findByText("0 de 1 linhas prontas, 1 com problema.")).toBeTruthy();
    expect(screen.getByText("Linha 2: Prazo no formato AAAA-MM-DD.")).toBeTruthy();
  });
});

/**
 * O que dá errado e o que a pessoa faz depois. O teste acima cobre os quatro
 * arquivos do critério; aqui ficam o arquivo grande demais, o envio que falha,
 * trocar o arquivo, fechar pelo relatório e a tarefa sem convite.
 */
describe("importação de CSV › erros e saídas", () => {
  function arquivoGrande(): File {
    const grande = new File(["Nome,E-mail\nAna,ana@exemplo.com"], "grande.csv", { type: "text/csv" });
    Object.defineProperty(grande, "size", { value: 3 * 1024 * 1024 });
    Object.defineProperty(grande, "text", { value: async () => "Nome,E-mail\nAna,ana@exemplo.com" });
    return grande;
  }

  it("arquivo acima do limite nem é lido", async () => {
    const usuario = userEvent.setup();
    montar("team");

    await usuario.upload(screen.getByLabelText("Escolher arquivo"), arquivoGrande());

    expect(await screen.findByRole("alert")).toHaveTextContent("O arquivo passa de 2 MB.");
    // Continua no passo do arquivo: nada de prévia de um arquivo que não entrou.
    expect(screen.queryByRole("button", { name: "Importar" })).toBeNull();
  });

  it("envio que falha mostra o motivo e não vira relatório", async () => {
    const usuario = userEvent.setup();
    const enviar = vi.fn(async (_alvo: AlvoDaImportacao, _corpo: Record<string, unknown>) => {
      throw new Error("A API recusou o lote.");
    });
    render(<ImportarModal aberto alvo="team" aoFechar={() => {}} enviar={enviar} />);

    await usuario.upload(screen.getByLabelText("Escolher arquivo"), arquivoCsv("Nome,E-mail\nAna,ana@exemplo.com"));
    await usuario.click(await screen.findByRole("button", { name: "Importar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("A API recusou o lote.");
    expect(screen.queryByText(/criados, .* atualizados/)).toBeNull();
    // O botão volta a ficar disponível: dá para tentar de novo.
    expect(screen.getByRole("button", { name: "Importar" })).toBeEnabled();
  });

  it("falha que não é Error cai na mensagem genérica", async () => {
    const usuario = userEvent.setup();
    const enviar = vi.fn(async (_alvo: AlvoDaImportacao, _corpo: Record<string, unknown>) => {
      throw "sem conexão";
    });
    render(<ImportarModal aberto alvo="team" aoFechar={() => {}} enviar={enviar} />);

    await usuario.upload(screen.getByLabelText("Escolher arquivo"), arquivoCsv("Nome,E-mail\nAna,ana@exemplo.com"));
    await usuario.click(await screen.findByRole("button", { name: "Importar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("A importação não respondeu. Tente de novo.");
  });

  it("trocar arquivo volta para o passo do arquivo", async () => {
    const usuario = userEvent.setup();
    montar("team");

    await usuario.upload(screen.getByLabelText("Escolher arquivo"), arquivoCsv("Nome,E-mail\nAna,ana@exemplo.com"));
    await usuario.click(await screen.findByRole("button", { name: "Trocar arquivo" }));

    expect(screen.getByLabelText("Escolher arquivo")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Importar" })).toBeNull();
  });

  it("fechar pelo relatório avisa a tela e zera o estado", async () => {
    const usuario = userEvent.setup();
    const aoFechar = vi.fn();
    const enviar = vi.fn(async (_alvo: AlvoDaImportacao, _corpo: Record<string, unknown>) => ({ ...VAZIO, criados: 1 }));
    render(<ImportarModal aberto alvo="team" aoFechar={aoFechar} enviar={enviar} />);

    await usuario.upload(screen.getByLabelText("Escolher arquivo"), arquivoCsv("Nome,E-mail\nAna,ana@exemplo.com"));
    await usuario.click(await screen.findByRole("button", { name: "Importar" }));
    await screen.findByText("1 criados, 0 atualizados, 0 pulados.");

    // A lixeira do modal também se chama "Fechar": o botão do relatório é o último.
    const botoes = screen.getAllByRole("button", { name: "Fechar" });
    await usuario.click(botoes[botoes.length - 1]);
    expect(aoFechar).toHaveBeenCalledTimes(1);
  });

  it("sem linha boa, importar fica desabilitado", async () => {
    const usuario = userEvent.setup();
    montar("team");

    await usuario.upload(screen.getByLabelText("Escolher arquivo"), arquivoCsv("Nome,E-mail\nAna,ana-arroba"));

    expect(await screen.findByText(/0 de 1 linhas prontas, 1 com problema/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Importar" })).toBeDisabled();
  });

  it("tarefas: o corpo não leva convite, e a tela é avisada do resultado", async () => {
    const usuario = userEvent.setup();
    const aoConcluir = vi.fn();
    const resposta = { ...VAZIO, criados: 1 };
    const enviar = vi.fn(async (_alvo: AlvoDaImportacao, _corpo: Record<string, unknown>) => resposta);
    render(<ImportarModal aberto alvo="tasks" aoFechar={() => {}} aoConcluir={aoConcluir} enviar={enviar} />);

    await usuario.upload(
      screen.getByLabelText("Escolher arquivo"),
      arquivoCsv("Título,Projeto\nRevisar contrato,API", "tarefas.csv"),
    );
    await usuario.click(await screen.findByRole("button", { name: "Importar" }));

    await waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    expect(enviar.mock.calls[0]![1]).not.toHaveProperty("convidar");
    expect(aoConcluir).toHaveBeenCalledWith(resposta);
  });

  it("remapear uma coluna obrigatória destrava a prévia", async () => {
    const usuario = userEvent.setup();
    montar("team");

    // Cabeçalho fora do nome esperado: a tela pede o mapeamento.
    await usuario.upload(screen.getByLabelText("Escolher arquivo"), arquivoCsv("Nome,Contato\nAna,ana@exemplo.com"));
    expect(await screen.findByText(/Falta escolher a coluna de: E-mail/)).toBeTruthy();

    await usuario.selectOptions(screen.getByLabelText(/E-mail/), "Contato");

    expect(await screen.findByText("1 de 1 linhas prontas, 0 com problema.")).toBeTruthy();
  });
});
