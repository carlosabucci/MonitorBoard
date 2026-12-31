/**
 * As duas tabelas do Financeiro: lançamentos e custo por pessoa.
 *
 * Cada coluna com `comparar` é um botão de ordenação, e é o único caminho que
 * executa aquelas funções de comparação. Errar uma delas não quebra build: a
 * coluna só ordena errado — valor comparado como texto põe "9" depois de "10",
 * e nome comparado sem `pt-BR` joga "Ávila" para o fim da lista.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { describe, expect, it, vi } from "vitest";
import { Financeiro } from "./Financeiro";

const lancamentos = [
  { id: "l1", data: "2026-01-10", descricao: "Servidor", categoria: "Infra", tipo: "saida" as const, valor: 900 },
  { id: "l2", data: "2026-02-02", descricao: "Assinatura", categoria: "Ferramentas", tipo: "saida" as const, valor: 90 },
  { id: "l3", data: "2026-12-20", descricao: "Contrato", categoria: "Receita", tipo: "entrada" as const, valor: 42000 },
];

const pessoas = [
  { id: "p1", nome: "Ávila Prado", cargo: "Design lead", score: 70, salario: 9000, mercado: 12500 },
  { id: "p2", nome: "Bruno Salles", cargo: "Eng. sênior", score: 90, salario: 12000, mercado: 11000 },
  { id: "p3", nome: "Carla Nunes", cargo: "Produto", score: 85, salario: 10500, mercado: 10400 },
];

function tela(extra: { aoNovoLancamento?: () => void } = {}) {
  return render(
    <ToastProvider>
      <Financeiro lancamentos={lancamentos} pessoas={pessoas} {...extra} />
    </ToastProvider>,
  );
}

/** O texto da primeira linha do corpo: quem a ordenação pôs no topo. */
function primeiraLinha(tabela: HTMLElement): string {
  return tabela.querySelectorAll("tbody tr")[0]?.textContent ?? "";
}

/** Abre a seção pelo menu de ações do cabeçalho, como o usuário faz. */
async function abrirSecao(usuario: ReturnType<typeof userEvent.setup>, chave: "financeiro.secao.pessoas") {
  await usuario.click(screen.getByRole("button", { name: texto("financeiro.acoes") }));
  await usuario.click(await screen.findByRole("menuitem", { name: texto(chave) }));
  return screen.findByRole("table");
}

describe("Financeiro › tabela de lançamentos", () => {
  it("ordena por descrição e inverte a direção no segundo clique", async () => {
    const usuario = userEvent.setup();
    tela();

    const tabela = screen.getAllByRole("table")[0]!;
    const coluna = within(tabela).getByRole("button", { name: new RegExp(texto("financeiro.coluna.descricao")) });

    await usuario.click(coluna);
    expect(primeiraLinha(tabela)).toContain("Assinatura");

    await usuario.click(coluna);
    expect(primeiraLinha(tabela)).toContain("Servidor");
  });

  it("compara valor como número: 90 vem antes de 900, e não depois", async () => {
    const usuario = userEvent.setup();
    tela();

    const tabela = screen.getAllByRole("table")[0]!;
    const coluna = within(tabela).getByRole("button", { name: new RegExp(texto("financeiro.coluna.valor")) });

    // Ordenando como texto, "90" cairia depois de "900" e "42000".
    await usuario.click(coluna);
    expect(primeiraLinha(tabela)).toContain("Assinatura");

    await usuario.click(coluna);
    expect(primeiraLinha(tabela)).toContain("Contrato");
  });
});

describe("Financeiro › tabela de pessoas", () => {
  it("ordena por score e por salário, nas duas direções", async () => {
    const usuario = userEvent.setup();
    tela();

    const tabela = await abrirSecao(usuario, "financeiro.secao.pessoas");

    const score = within(tabela).getByRole("button", { name: new RegExp(texto("financeiro.coluna.score")) });
    await usuario.click(score);
    expect(primeiraLinha(tabela)).toContain("Ávila Prado");
    await usuario.click(score);
    expect(primeiraLinha(tabela)).toContain("Bruno Salles");

    const salario = within(tabela).getByRole("button", { name: new RegExp(texto("financeiro.coluna.salario")) });
    await usuario.click(salario);
    expect(primeiraLinha(tabela)).toContain("Ávila Prado");
    await usuario.click(salario);
    expect(primeiraLinha(tabela)).toContain("Bruno Salles");
  });

  it("ordena nome com acento no lugar certo do alfabeto", async () => {
    const usuario = userEvent.setup();
    tela();

    const tabela = await abrirSecao(usuario, "financeiro.secao.pessoas");
    const coluna = within(tabela).getByRole("button", { name: new RegExp(texto("financeiro.coluna.pessoa")) });

    // Com `localeCompare` em pt-BR, "Ávila" abre a lista; sem ele, o "Á" cai depois do "C".
    await usuario.click(coluna);
    expect(primeiraLinha(tabela)).toContain("Ávila Prado");

    await usuario.click(coluna);
    expect(primeiraLinha(tabela)).toContain("Carla Nunes");
  });
});

describe("Financeiro › ação de novo lançamento", () => {
  it("chama o callback quando a tela sabe abrir o formulário", async () => {
    const usuario = userEvent.setup();
    const aoNovoLancamento = vi.fn();
    tela({ aoNovoLancamento });

    await usuario.click(screen.getByRole("button", { name: texto("financeiro.novoLancamento") }));

    expect(aoNovoLancamento).toHaveBeenCalledTimes(1);
  });

  it("sem callback, o botão fica desabilitado e diz por quê", () => {
    tela();

    const botao = screen.getByRole("button", { name: texto("financeiro.novoLancamento") });
    expect(botao).toBeDisabled();
    expect(botao).toHaveAttribute("title", texto("financeiro.novoLancamentoIndisponivel"));
  });
});
