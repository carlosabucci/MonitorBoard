/**
 * A lista da Gestão: filtros, números, convites e o recorte do CSV (#790).
 *
 * O que já estava preso era o menu da pessoa (acesso, remover, permissões). O
 * que faltava é o resto da tela: os dois filtros que combinam, os quatro
 * números do topo, a lista de convites pendentes e o arquivo sair com o recorte
 * que está na tela.
 */
import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Gestao } from "./Gestao";
import { CHAVE_PAPEL } from "./features/team/papeis";
import type { MembroEquipe } from "./features/team/team-page";
import type { Convite } from "./Gestao";

const exportarArquivo = vi.fn();

vi.mock("./csv", async (importOriginal) => {
  const real = await importOriginal<typeof import("./csv")>();
  return {
    ...real,
    exportarArquivo: (...args: unknown[]) => exportarArquivo(...args),
  };
});

const MEMBROS: MembroEquipe[] = [
  { id: "g1", nome: "Ana Ribeiro", iniciais: "AR", cargo: "Tech lead", departamento: "Engenharia", papel: "admin", email: "ana@exemplo.com", ultimoAcesso: "agora", online: true, situacao: "ativo" },
  { id: "g2", nome: "Bruno Salles", iniciais: "BS", cargo: "Designer", departamento: "Produto", papel: "membro", email: "bruno@exemplo.com", ultimoAcesso: "ontem", online: false, situacao: "ativo" },
  { id: "g3", nome: "Carla Dias", iniciais: "CD", cargo: "Fundadora", departamento: "Engenharia", papel: "owner", email: "carla@exemplo.com", ultimoAcesso: "—", online: true, situacao: "ativo" },
  { id: "g4", nome: "Diego Sato", iniciais: "DS", cargo: "Product manager", departamento: "Produto", papel: "manager", email: "diego@exemplo.com", ultimoAcesso: "há 2 dias", online: false, situacao: "ativo" },
];

const CONVITES: Convite[] = [
  { id: "i1", codigo: "ABC-123", estado: "ativo", criadoPor: "Ana Ribeiro", expiraEm: "em 2 dias", nota: "", usadoPor: null },
  { id: "i2", codigo: "OLD-999", estado: "expirado", criadoPor: "Ana Ribeiro", expiraEm: "expirou", nota: "", usadoPor: null },
];

const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

function montar(props: Partial<Parameters<typeof Gestao>[0]> = {}) {
  return renderTela(<Gestao membros={MEMBROS} convites={CONVITES} {...props} />);
}

function nomesNaTabela() {
  const tabela = screen.getByRole("table", { name: texto("gestao.pessoas.titulo") });
  return MEMBROS.filter((m) => within(tabela).queryAllByText(m.nome).length > 0).map((m) => m.nome);
}

function lateral() {
  return within(screen.getByRole("complementary", { name: texto("gestao.lateral") }));
}

async function escolherNoMenu(rotulo: string, item: string) {
  await userEvent.click(screen.getByRole("button", { name: rotulo }));
  await userEvent.click(screen.getByRole("menuitem", { name: item }));
}

beforeEach(() => {
  exportarArquivo.mockReset();
  exportarArquivo.mockResolvedValue(null);
  vi.stubEnv("VITE_MOCKS", "0");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Gestão — filtros", () => {
  it("sem filtro, a tabela traz todo mundo", () => {
    montar();

    expect(nomesNaTabela()).toEqual(["Ana Ribeiro", "Bruno Salles", "Carla Dias", "Diego Sato"]);
  });

  it("o filtro de time deixa só o departamento escolhido", async () => {
    montar();
    await escolherNoMenu(texto("gestao.filtro.times"), "Engenharia");

    expect(nomesNaTabela()).toEqual(["Ana Ribeiro", "Carla Dias"]);
  });

  it("o filtro de acesso deixa só o papel escolhido e o chip acompanha", async () => {
    montar();
    await escolherNoMenu(texto("gestao.filtro.acesso"), texto(CHAVE_PAPEL.admin));

    expect(nomesNaTabela()).toEqual(["Ana Ribeiro"]);
    expect(screen.getByRole("button", { name: texto(CHAVE_PAPEL.admin) })).toBeInTheDocument();
  });

  it("time e acesso valem juntos", async () => {
    montar();
    await escolherNoMenu(texto("gestao.filtro.times"), "Produto");
    await escolherNoMenu(texto("gestao.filtro.acesso"), texto(CHAVE_PAPEL.manager));

    expect(nomesNaTabela()).toEqual(["Diego Sato"]);
  });

  it("Ver todas limpa o filtro de acesso", async () => {
    montar();
    await escolherNoMenu(texto("gestao.filtro.acesso"), texto(CHAVE_PAPEL.admin));
    await userEvent.click(screen.getByRole("button", { name: texto("gestao.verTodas") }));

    expect(nomesNaTabela()).toHaveLength(4);
  });

  it("filtro sem ninguém mostra o vazio da tabela", async () => {
    montar({ membros: [MEMBROS[1]] });
    await escolherNoMenu(texto("gestao.filtro.acesso"), texto(CHAVE_PAPEL.admin));

    expect(nomesNaTabela()).toEqual([]);
    expect(screen.getByText(texto("gestao.vazioPessoas"))).toBeInTheDocument();
  });
});

describe("Gestão — os números do topo", () => {
  it("conta pessoas e administradores no resumo", () => {
    montar();

    expect(
      screen.getByText(texto("gestao.resumoPessoas", undefined, { pessoas: 4, admins: 2 })),
    ).toBeInTheDocument();
  });

  it("o último acesso é o primeiro que existe, não o traço da Carla", () => {
    montar();

    // Duas vezes: na linha da Ana e no cartão do topo. A Carla vem depois e tem
    // "—", então se a conta pegasse o primeiro membro o cartão mostraria traço.
    expect(screen.getAllByText("agora")).toHaveLength(2);
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });
});

describe("Gestão — convites pendentes", () => {
  it("lista só o convite ativo, com código e origem", () => {
    montar();

    const pendentes = lateral();
    expect(pendentes.getByText("ABC-123")).toBeInTheDocument();
    expect(pendentes.queryByText("OLD-999")).not.toBeInTheDocument();
    expect(
      pendentes.getByText(
        `${texto("gestao.estado.ativo")} · ${texto("gestao.criadoPor", undefined, { nome: "Ana Ribeiro" })} · em 2 dias`,
      ),
    ).toBeInTheDocument();
  });

  it("sem convite e sem demonstração, diz que não há nenhum", () => {
    montar({ convites: [] });

    expect(lateral().getByText(texto("gestao.vazio"))).toBeInTheDocument();
  });

  it("a validade padrão aparece quando existe e some quando é zero", () => {
    montar({ expiracaoPadraoHoras: 48 });
    expect(screen.getByText(texto("gestao.validadeNota", undefined, { horas: 48 }))).toBeInTheDocument();

    screen.getByText(texto("gestao.validadeNota", undefined, { horas: 48 })).remove();
    montar({ expiracaoPadraoHoras: 0 });
    expect(screen.queryByText(texto("gestao.validadeNota", undefined, { horas: 0 }))).not.toBeInTheDocument();
  });
});

describe("Gestão — ações", () => {
  it("o CSV leva o recorte do filtro", async () => {
    montar();
    await escolherNoMenu(texto("gestao.filtro.times"), "Engenharia");

    await userEvent.click(screen.getByRole("button", { name: texto("gestao.acoes") }));
    await userEvent.click(await screen.findByRole("menuitem", { name: texto("gestao.exportar") }));

    expect(exportarArquivo).toHaveBeenCalledTimes(1);
    const [, colunas, linhas] = exportarArquivo.mock.calls[0];
    expect(colunas).toHaveLength(6);
    expect((linhas as MembroEquipe[]).map((m) => m.id)).toEqual(["g1", "g3"]);
  });

  it("o menu revoga os ativos e limpa os expirados", async () => {
    const aoRevogarAtivos = vi.fn();
    const aoLimparExpirados = vi.fn();
    montar({ aoRevogarAtivos, aoLimparExpirados });

    await userEvent.click(screen.getByRole("button", { name: texto("gestao.acoes") }));
    await userEvent.click(await screen.findByRole("menuitem", { name: texto("gestao.revogar") }));
    expect(aoRevogarAtivos).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole("button", { name: texto("gestao.acoes") }));
    await userEvent.click(await screen.findByRole("menuitem", { name: texto("gestao.limpar") }));
    expect(aoLimparExpirados).toHaveBeenCalledTimes(1);
  });

  it("convidar pessoa chama quem a tela recebeu", async () => {
    const aoConvidar = vi.fn();
    montar({ aoConvidar });

    await userEvent.click(screen.getByRole("button", { name: texto("gestao.convidar") }));

    expect(aoConvidar).toHaveBeenCalledTimes(1);
  });
});
