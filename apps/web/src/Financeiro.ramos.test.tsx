/**
 * Os recortes da tela de Financeiro (#790).
 *
 * Três coisas já saíram erradas sem quebrar build: a faixa de salário contra o
 * mercado (abaixo / na faixa / acima), o estado da busca (carregando, falha,
 * sem acesso) e o lançamento sem status. As três aparecem na tela como número
 * ou como espaço vazio, então só teste pega.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { describe, expect, it } from "vitest";
import { texto } from "@monitorboard/i18n";
import { Financeiro, type Lancamento, type PessoaCusto } from "./Financeiro";

function montar(props: Parameters<typeof Financeiro>[0] = {}) {
  return render(
    <ToastProvider>
      <Financeiro {...props} />
    </ToastProvider>,
  );
}

const PESSOAS: PessoaCusto[] = [
  { id: "p1", nome: "Ana Ribeiro", cargo: "Product Designer", salario: 8000, mercado: 10000, score: 72 },
  { id: "p2", nome: "Diego Prado", cargo: "Dev sênior", salario: 12000, mercado: 10000, score: 88 },
  { id: "p3", nome: "Marina Alves", cargo: "Product Manager", salario: 10000, mercado: 10000, score: 80 },
];

const LANCAMENTOS: Lancamento[] = [
  { id: "l1", descricao: "Assinatura de design", valor: 240, tipo: "saida", categoria: "Ferramentas", data: "2026-12-20", status: "pending" },
  { id: "l2", descricao: "Contrato mensal", valor: 12000, tipo: "entrada", categoria: "Receita", data: "2026-12-18", status: "paid" },
  { id: "l3", descricao: "Sem status", valor: 90, tipo: "saida", categoria: "Outros", data: "2026-12-15" },
];

describe("Financeiro — recortes", () => {
  it("sem acesso mostra o aviso do cargo e mantém o cabeçalho", () => {
    montar({ estado: "sem_acesso" });

    expect(screen.getByText(texto("financeiro.semAcesso"))).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: texto("financeiro.titulo") })).toBeInTheDocument();
  });

  it("falha mostra o aviso de tela indisponível com Tentar de novo", () => {
    montar({ estado: "falha", aoTentarDeNovo: () => undefined });

    expect(screen.getByText(texto("comum.telaIndisponivel"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: texto("comum.tentarDeNovo") })).toBeInTheDocument();
  });

  it("pessoa abaixo, na faixa e acima do mercado recebem a faixa certa", async () => {
    montar({ pessoas: PESSOAS });
    // As seções moram no menu ⋯ da barra, não em abas: abre o menu e escolhe.
    await userEvent.click(screen.getByRole("button", { name: texto("financeiro.acoes") }));
    await userEvent.click(await screen.findByText(texto("financeiro.secao.pessoas")));

    expect(screen.getByText(texto("financeiro.situacao.abaixo"))).toBeInTheDocument();
    expect(screen.getByText(texto("financeiro.situacao.acima"))).toBeInTheDocument();
    expect(screen.getByText(texto("financeiro.situacao.justo"))).toBeInTheDocument();
  });

  it("lançamento sem status mostra travessão em vez de selo vazio", () => {
    montar({ lancamentos: LANCAMENTOS });

    expect(screen.getByText("Sem status")).toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("trocar de seção troca o conteúdo da tela", async () => {
    montar();

    await userEvent.click(screen.getByRole("button", { name: texto("financeiro.acoes") }));
    await userEvent.click(await screen.findByText(texto("financeiro.secao.simulador")));
    expect(screen.getByText(texto("financeiro.simulador.titulo"))).toBeInTheDocument();
  });
});
