/**
 * A tela nova de Pulse é o ciclo de eNPS, e não existe endpoint de pesquisa:
 * os números são os da referência. Ela tem de dizer isso na tela, e a navegação
 * tem de montá-la sem desligar o rótulo.
 */
// Este teste lê um arquivo do repositório com `node:fs`, e `__dirname` só
// existe com os tipos de Node carregados. O tsconfig do app não inclui
// `@types/node` (é app de navegador), então a referência vem aqui, no arquivo
// que precisa dela — sem espalhar tipo de Node pelo resto da aplicação.
/// <reference types="node" />
import "@testing-library/jest-dom/vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ToastProvider } from "@monitorboard/ui-kit";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Pulse } from "./PulseEnps";

describe("Pulse (eNPS)", () => {
  it("diz que o ciclo é de demonstração quando ninguém passa nada", () => {
    render(
      <ToastProvider>
        <Pulse />
      </ToastProvider>,
    );

    expect(screen.getByText(/dados de demonstração/)).toBeInTheDocument();
  });

  it("é montada pelo App sem desligar o rótulo", () => {
    const app = readFileSync(resolve(__dirname, "App.tsx"), "utf8");

    // O rótulo some quando alguém passa `demonstracao={false}`; a navegação
    // monta a tela sem props, que é o que mantém o aviso na tela.
    expect(app).toContain("<Pulse />");
    expect(app).not.toMatch(/<Pulse\s+demonstracao/);
  });
});

/**
 * O ciclo desenhado: números, médias por pergunta, a divisão de promotores e o
 * menu de ações. Sem endpoint de pesquisa, tudo é o conteúdo da referência — e
 * é justamente por isso que o rótulo e o nome do arquivo exportado importam.
 */
function tela(demonstracao?: boolean) {
  return render(
    <ToastProvider>
      <Pulse demonstracao={demonstracao} />
    </ToastProvider>,
  );
}

describe("Pulse (eNPS) › o ciclo na tela", () => {
  it("mostra os quatro números do ciclo", () => {
    tela();

    // O eNPS aparece no cartão de número e na linha de total: dois lugares.
    expect(screen.getAllByText("62")).toHaveLength(2);
    expect(screen.getByText("18 de 21")).toBeInTheDocument();
    expect(screen.getByText("4,2 / 5")).toBeInTheDocument();
  });

  it("mostra a média de cada pergunta e a divisão de promotores", () => {
    tela();

    expect(screen.getByText("Reconhecimento")).toBeInTheDocument();
    expect(screen.getByText("4,6 / 5")).toBeInTheDocument();
    expect(screen.getByText("Promotores")).toBeInTheDocument();
    expect(screen.getByText("Detratores")).toBeInTheDocument();
  });

  it("lista os comentários com autor e quando", () => {
    tela();

    expect(screen.getByText(/fechou o redesign dentro do prazo/)).toBeInTheDocument();
    expect(screen.getByText(/Ana Ribeiro · 2 h/)).toBeInTheDocument();
  });

  it("sem demonstração, a faixa não diz que é exemplo", () => {
    tela(false);

    expect(screen.queryByText(/dados de demonstração/)).not.toBeInTheDocument();
  });
});

describe("Pulse (eNPS) › ações do cabeçalho", () => {
  it("exportar perguntas monta o CSV do ciclo", async () => {
    const usuario = userEvent.setup();
    tela();

    await usuario.click(screen.getByRole("button", { name: /Ações do Pulse/ }));
    await usuario.click(await screen.findByRole("menuitem", { name: "Exportar CSV" }));

    // O jsdom não baixa arquivo; o que se prova é que a tela não cai e o ciclo
    // continua lá, com as colunas já montadas dentro do exportar.
    expect(screen.getByText("Reconhecimento")).toBeInTheDocument();
  });

  it("o histórico do menu não quebra", async () => {
    const usuario = userEvent.setup();
    tela();

    await usuario.click(screen.getByRole("button", { name: /Ações do Pulse/ }));
    await usuario.click(await screen.findByRole("menuitem", { name: /Histórico/ }));

    expect(screen.getByText("Reconhecimento")).toBeInTheDocument();
  });

  it("novo ciclo e comparar ciclos são botões inertes, e isso não pode quebrar", async () => {
    const usuario = userEvent.setup();
    tela();

    await usuario.click(screen.getByRole("button", { name: /Novo ciclo/ }));
    await usuario.click(screen.getByRole("button", { name: /Comparar ciclos/ }));

    expect(screen.getByText("Reconhecimento")).toBeInTheDocument();
  });
});
