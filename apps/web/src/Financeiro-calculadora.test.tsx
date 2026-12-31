/**
 * A calculadora da tela de Financeiro (#790).
 *
 * O Financeiro mede 55,88% de funções, e as duas contas da tela (simulador de
 * custo e margem/preço) são justamente as que ninguém chama em teste. São contas
 * de dinheiro: um `Number("")` que vira zero sem querer, um `Math.max` faltando
 * ou uma margem de 100% que divide por zero dão número errado com cara de certo.
 */
import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { describe, expect, it } from "vitest";
import { Financeiro } from "./Financeiro";

const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

function montar(props: Partial<Parameters<typeof Financeiro>[0]> = {}) {
  return renderTela(<Financeiro {...props} />);
}

async function abrirSecao(nome: string, titulo: string) {
  await userEvent.click(screen.getByRole("button", { name: texto("financeiro.acoes") }));
  // Mesmo caminho do teste de recortes desta tela: o item do menu é achado pelo
  // texto, não pelo role.
  await userEvent.click(await screen.findByText(nome));
  expect(await screen.findByText(titulo)).toBeInTheDocument();
}

function campo(rotulo: string) {
  return screen.getByLabelText(rotulo);
}

async function trocar(rotulo: string, valor: string) {
  const entrada = campo(rotulo);
  await userEvent.clear(entrada);
  await userEvent.type(entrada, valor);
}

describe("Financeiro — simulador de custo", () => {
  it("abre com a conta feita: time, total e resultado do mês", async () => {
    montar();
    await abrirSecao(texto("financeiro.secao.simulador"), texto("financeiro.simulador.titulo"));

    // 12 × 9.400 = 112.800 de time; + 38.000 = 150.800; 84.200 − 150.800.
    expect(screen.getByText(/112\.800/)).toBeInTheDocument();
    expect(screen.getByText(/150\.800/)).toBeInTheDocument();
    expect(screen.getByText(/66\.600/)).toBeInTheDocument();
  });

  it("mudar o tamanho da equipe refaz a conta na hora", async () => {
    montar();
    await abrirSecao(texto("financeiro.secao.simulador"), texto("financeiro.simulador.titulo"));

    await trocar(texto("financeiro.simulador.equipe"), "2");

    // 2 × 9.400 = 18.800; + 38.000 = 56.800.
    expect(screen.getByText(/18\.800/)).toBeInTheDocument();
    expect(screen.getByText(/56\.800/)).toBeInTheDocument();
  });

  it("campo apagado conta como zero, não como NaN", async () => {
    montar();
    await abrirSecao(texto("financeiro.secao.simulador"), texto("financeiro.simulador.titulo"));

    // Apagar o campo é o caso do `Number("")` que viraria NaN sem o `|| 0`.
    await userEvent.clear(campo(texto("financeiro.simulador.salario")));

    // Sem salário, o custo do time zera e sobra o fixo.
    expect(screen.getAllByText(/0,00/).length).toBeGreaterThan(0);
    expect(screen.getByText(/38\.000/)).toBeInTheDocument();
  });

  it("com custo baixo, o resultado do mês fica positivo", async () => {
    montar();
    await abrirSecao(texto("financeiro.secao.simulador"), texto("financeiro.simulador.titulo"));

    await trocar(texto("financeiro.simulador.equipe"), "1");
    await trocar(texto("financeiro.simulador.salario"), "1000");
    await trocar(texto("financeiro.simulador.fixos"), "0");

    // 84.200 − 1.000.
    expect(screen.getByText(/83\.200/)).toBeInTheDocument();
  });
});

describe("Financeiro — margem e preço", () => {
  it("com margem de 30%, a hora sai do custo dividido por 0,7", async () => {
    montar();
    await abrirSecao(texto("financeiro.secao.precos"), texto("financeiro.precos.titulo"));

    // 92 / 0,7 = 131,428...; o dia são oito horas.
    expect(screen.getAllByText(/131,4/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/1\.051/).length).toBeGreaterThan(0);
  });

  it("mudar o custo por hora refaz o preço", async () => {
    montar();
    await abrirSecao(texto("financeiro.secao.precos"), texto("financeiro.precos.titulo"));

    await trocar(texto("financeiro.precos.custoHora"), "140");

    expect(screen.getAllByText(/200,00/).length).toBeGreaterThan(0);
  });

  it("horas do mês zerada vira uma hora, em vez de dividir por zero", async () => {
    montar();
    await abrirSecao(texto("financeiro.secao.precos"), texto("financeiro.precos.titulo"));

    await trocar(texto("financeiro.precos.horas"), "0");

    // Com uma hora no mês, o total do mês é o preço da hora: o valor aparece
    // duas vezes (hora e mês).
    expect(screen.getAllByText(/131,4/).length).toBeGreaterThanOrEqual(2);
  });
});
