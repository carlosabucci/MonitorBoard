/**
 * A lista da tela de Equipe (#790).
 *
 * O que já estava preso era o "Abrir" da Gestão cair na pessoa certa. Faltava o
 * resto da lista: os quatro filtros, a busca que olha nome, e-mail, departamento
 * e cargo, o resumo do cabeçalho, a ida e volta para a página da pessoa, e o
 * CSV sair com o recorte que está na tela.
 *
 * O CSV é o que mais engana: a tela declara as colunas e passa a lista já
 * filtrada, e se ela passasse `membros` em vez de `visiveis` o arquivo sairia
 * com a equipe inteira mesmo depois de filtrar. É isso que o teste prende.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TeamPage, type MembroEquipe } from "./team-page";

const exportarArquivo = vi.fn();

vi.mock("../../csv", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../csv")>();
  return {
    ...real,
    exportarArquivo: (...args: unknown[]) => exportarArquivo(...args),
  };
});

const MEMBROS: MembroEquipe[] = [
  {
    id: "u-1",
    nome: "Ana Ribeiro",
    iniciais: "AR",
    cargo: "Product designer",
    departamento: "Design",
    papel: "admin",
    email: "ana@exemplo.com",
    ultimoAcesso: "hoje",
    online: true,
    situacao: "ativo",
  },
  {
    id: "u-2",
    nome: "Bruno Salles",
    iniciais: "BS",
    cargo: "Engenheiro",
    departamento: "Engenharia",
    papel: "membro",
    email: "bruno@exemplo.com",
    ultimoAcesso: "ontem",
    online: false,
    situacao: "ativo",
  },
  {
    id: "u-3",
    nome: "Carla Dias",
    iniciais: "CD",
    cargo: "Fundadora",
    departamento: "Diretoria",
    papel: "owner",
    email: "carla@exemplo.com",
    ultimoAcesso: "há 2 dias",
    online: true,
    situacao: "suspenso",
  },
  {
    id: "u-4",
    nome: "Diego Sato",
    iniciais: "DS",
    cargo: "Tech lead",
    departamento: "Engenharia",
    papel: "membro",
    email: "diego@exemplo.com",
    ultimoAcesso: "convite enviado",
    situacao: "pendente",
  },
];

function montar(props: Partial<Parameters<typeof TeamPage>[0]> = {}) {
  return render(
    <ToastProvider>
      <TeamPage membros={MEMBROS} {...props} />
    </ToastProvider>,
  );
}

function nomesNaTela() {
  return MEMBROS.filter((m) => screen.queryAllByText(m.nome).length > 0).map((m) => m.nome);
}

beforeEach(() => {
  exportarArquivo.mockReset();
  exportarArquivo.mockResolvedValue(null);
});

describe("Equipe — filtros", () => {
  it("sem filtro, a lista traz todo mundo", () => {
    montar();
    expect(nomesNaTela()).toEqual(["Ana Ribeiro", "Bruno Salles", "Carla Dias", "Diego Sato"]);
  });

  it("o filtro de admins inclui quem é dono da conta", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: texto("equipe.filtro.admins") }));

    expect(nomesNaTela()).toEqual(["Ana Ribeiro", "Carla Dias"]);
  });

  it("o filtro de suspensos deixa só a conta suspensa", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: texto("equipe.filtro.suspensos") }));

    expect(nomesNaTela()).toEqual(["Carla Dias"]);
  });

  it("o filtro de pendentes deixa só quem ainda não aceitou", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: texto("equipe.filtro.pendentes") }));

    expect(nomesNaTela()).toEqual(["Diego Sato"]);
  });

  it("voltar para todos devolve a lista inteira", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: texto("equipe.filtro.pendentes") }));
    await userEvent.click(screen.getByRole("button", { name: texto("equipe.filtro.todos") }));

    expect(nomesNaTela()).toHaveLength(4);
  });
});

describe("Equipe — busca", () => {
  async function buscar(termo: string) {
    await userEvent.type(screen.getByLabelText(texto("equipe.buscar")), termo);
  }

  it("acha pelo nome", async () => {
    montar();
    await buscar("bruno");

    expect(nomesNaTela()).toEqual(["Bruno Salles"]);
  });

  it("acha pelo e-mail", async () => {
    montar();
    await buscar("diego@exemplo");

    expect(nomesNaTela()).toEqual(["Diego Sato"]);
  });

  it("acha pelo departamento", async () => {
    montar();
    await buscar("engenharia");

    expect(nomesNaTela()).toEqual(["Bruno Salles", "Diego Sato"]);
  });

  it("acha pelo cargo", async () => {
    montar();
    await buscar("fundadora");

    expect(nomesNaTela()).toEqual(["Carla Dias"]);
  });

  it("sem correspondência, diz que não achou em vez de mostrar lista vazia", async () => {
    montar();
    await buscar("ninguém com esse nome");

    expect(nomesNaTela()).toEqual([]);
    expect(screen.getByText(texto("equipe.vazio"))).toBeInTheDocument();
  });

  it("a busca e o filtro valem juntos", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: texto("equipe.filtro.admins") }));
    await buscar("carla");

    expect(nomesNaTela()).toEqual(["Carla Dias"]);
  });
});

describe("Equipe — resumo do cabeçalho", () => {
  it("conta total, online e pendentes, e online só conta conta ativa", () => {
    montar();

    // Carla está online mas suspensa: não entra no número de online.
    expect(
      screen.getByText(texto("equipe.resumo", undefined, { total: 4, online: 1, pendentes: 1 })),
    ).toBeInTheDocument();
  });
});

describe("Equipe — exportar o recorte", () => {
  it("o CSV leva só as linhas que estão na tela", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: texto("equipe.filtro.admins") }));

    const [gatilho] = screen.getAllByRole("button", { name: texto("equipe.acoes") });
    await userEvent.click(gatilho);
    await userEvent.click(await screen.findByText(texto("equipe.exportar")));

    expect(exportarArquivo).toHaveBeenCalledTimes(1);
    const [, colunas, linhas] = exportarArquivo.mock.calls[0];
    expect(colunas).toHaveLength(5);
    expect((linhas as MembroEquipe[]).map((m) => m.nome)).toEqual(["Ana Ribeiro", "Carla Dias"]);
  });
});

describe("Equipe — ir para a pessoa e voltar", () => {
  it("abrir a linha mostra a página da pessoa, e voltar devolve a lista", async () => {
    // A página da pessoa busca as notas de RH; sem API o bloco mostra o erro,
    // que não interessa aqui.
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sem api")));
    montar();

    await userEvent.click(screen.getAllByText("Bruno Salles")[0]);
    expect(await screen.findByRole("heading", { name: "Bruno Salles" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: texto("pessoa.voltar") }));

    expect(screen.queryByRole("heading", { name: "Bruno Salles" })).not.toBeInTheDocument();
    expect(nomesNaTela()).toContain("Ana Ribeiro");
    vi.unstubAllGlobals();
  });
});

describe("Equipe — estados da tela", () => {
  it("falha com dado na mão mantém a lista e o cabeçalho", () => {
    // A regra do `ConteudoDaTela`, a mesma de Painel e Calendário, é
    // `falha && vazio`: com dado na mão a lista fica. O aviso convivendo com o
    // dado velho é decisão de produto em aberto; quando ela chegar, a lista
    // continua na tela e é isso que este teste guarda.
    montar({ falha: true });

    expect(screen.getByText(texto("equipe.titulo"))).toBeInTheDocument();
    expect(nomesNaTela()).toHaveLength(4);
  });

  it("falha sem nenhum dado troca a lista pelo aviso", () => {
    render(
      <ToastProvider>
        <TeamPage membros={[]} falha />
      </ToastProvider>,
    );

    expect(screen.getByText(texto("equipe.titulo"))).toBeInTheDocument();
    expect(screen.getAllByText(texto("comum.telaIndisponivel")).length).toBeGreaterThan(0);
    // A lista sai de cena; a aba continua, porque ela é a seção da tela.
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("equipe sem ninguém mostra a aba e o texto de vazio", () => {
    render(
      <ToastProvider>
        <TeamPage membros={[]} />
      </ToastProvider>,
    );

    expect(screen.getByRole("tab", { name: new RegExp(`^${texto("equipe.aba.pessoas")}`) })).toBeInTheDocument();
    expect(screen.getByText(texto("equipe.vazio"))).toBeInTheDocument();
  });

  it("convidar e importar chamam quem a tela recebeu", async () => {
    const aoConvidar = vi.fn();
    const aoImportar = vi.fn();
    montar({ aoConvidar, aoImportar });

    await userEvent.click(screen.getByRole("button", { name: texto("equipe.convidar") }));
    expect(aoConvidar).toHaveBeenCalledTimes(1);

    const [gatilho] = screen.getAllByRole("button", { name: texto("equipe.acoes") });
    await userEvent.click(gatilho);
    await userEvent.click(await screen.findByText(texto("importar.abrir")));
    expect(aoImportar).toHaveBeenCalledTimes(1);
  });
});
