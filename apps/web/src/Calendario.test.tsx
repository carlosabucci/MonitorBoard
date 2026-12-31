/**
 * O calendário mostrava "Dezembro" sem ano e não tinha como andar de mês: a
 * referência tem setas na barra e o ano no cabeçalho. Este teste prende as duas
 * coisas.
 */
import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { ToastProvider } from "@monitorboard/ui-kit";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { texto } from "@monitorboard/i18n";
import { Calendario, type EventoCalendario } from "./Calendario";

/** A tela usa `useToast`: monta com o provider, como o shell. */
const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

const eventos: EventoCalendario[] = [
  { id: "e1", titulo: "Revisão do plano", data: "2026-12-30", hora: "10:00", tipo: "reuniao" },
];

/**
 * A API passou a filtrar por data (auditoria P5): sem a tela pedir a janela do
 * mês visitado, andar com as setas mostraria mês vazio.
 */
describe("Calendario — janela do mês pedida à API", () => {
  it("pede o mês novo ao andar de mês e desenha o que voltou", async () => {
    const aoPedirMes = vi.fn(async () => [
      { id: "e2", titulo: "Retrospectiva", data: "2027-01-12", hora: "09:00", tipo: "reuniao" as const },
    ]);

    renderTela(
      <Calendario mes="2026-12" eventos={eventos} hoje="2026-12-29" aoPedirMes={aoPedirMes} />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Próximo mês" }));

    await waitFor(() => expect(aoPedirMes).toHaveBeenCalledWith("2027-01"));
    await waitFor(() =>
      expect(screen.getAllByText("Retrospectiva").length).toBeGreaterThan(0),
    );
    // O contador do cabeçalho passa a ser o do mês novo: um evento, não o de
    // dezembro. É o que prova que a tela trocou a lista, e não só o título.
    expect(screen.getAllByText(/Janeiro 2027 · 1 eventos/).length).toBeGreaterThan(0);
  });

  it("sem a função de busca, a tela desenha só o que veio na prop", async () => {
    renderTela(<Calendario mes="2026-12" eventos={eventos} hoje="2026-12-29" />);

    await userEvent.click(screen.getByRole("button", { name: "Próximo mês" }));

    await waitFor(() => expect(screen.getAllByText(/Janeiro 2027 · 0 eventos/).length).toBeGreaterThan(0));
  });
});

describe("Calendario — cabeçalho e navegação", () => {
  it("mostra mês com ano e a contagem de eventos", () => {
    renderTela(<Calendario mes="2026-12" eventos={eventos} hoje="2026-12-29" />);

    expect(screen.getByRole("heading", { name: "Calendário" })).toBeInTheDocument();
    expect(screen.getAllByText("Dezembro 2026 · 1 eventos na empresa").length).toBeGreaterThan(0);
  });

  it("as setas da barra andam de mês", async () => {
    renderTela(<Calendario mes="2026-12" eventos={eventos} hoje="2026-12-29" />);

    await userEvent.click(screen.getByRole("button", { name: "Próximo mês" }));
    expect(screen.getAllByText(/Janeiro 2027/).length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    await userEvent.click(screen.getByRole("button", { name: "Mês anterior" }));
    expect(screen.getAllByText(/Novembro 2026/).length).toBeGreaterThan(0);
  });

  it("o cartão do dia mostra hoje com a data por extenso e a hora do evento", () => {
    renderTela(<Calendario mes="2026-12" eventos={eventos} hoje="2026-12-30" />);

    expect(screen.getByText("Hoje · 30 de dezembro")).toBeInTheDocument();
    expect(screen.getAllByText("1 evento")).toHaveLength(2);
    expect(screen.getAllByText("Revisão do plano").length).toBeGreaterThan(1);
    expect(screen.getByText("10:00 · Reunião")).toBeInTheDocument();
  });

  it("o prazo do mês mostra quantos dias faltam", () => {
    const comPrazo: EventoCalendario[] = [
      ...eventos,
      { id: "p1", titulo: "Fechamento financeiro", data: "2026-12-30", tipo: "prazo" },
    ];
    renderTela(<Calendario mes="2026-12" eventos={comPrazo} hoje="2026-12-27" />);

    expect(screen.getByText("em 3 dias")).toBeInTheDocument();
  });

  it("o filtro da barra esconde o tipo desmarcado", async () => {
    const dois: EventoCalendario[] = [
      ...eventos,
      { id: "p1", titulo: "Fechamento financeiro", data: "2026-12-30", tipo: "prazo" },
    ];
    renderTela(<Calendario mes="2026-12" eventos={dois} hoje="2026-12-30" />);

    expect(screen.getAllByText("2 eventos")).toHaveLength(2);

    await userEvent.click(screen.getByRole("button", { name: "Filtrar" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "✓ Prazo" }));

    expect(screen.getAllByText("1 evento")).toHaveLength(2);
    expect(screen.queryByText("Fechamento financeiro")).not.toBeInTheDocument();
  });

  it("a semana usa a grade do mês: dias no topo e evento como barra", async () => {
    renderTela(<Calendario mes="2026-12" eventos={eventos} hoje="2026-12-30" />);

    await userEvent.click(screen.getByRole("tab", { name: "Semana" }));

    expect(screen.getByText("Dom")).toBeInTheDocument();
    expect(screen.getByText("Sáb")).toBeInTheDocument();
    expect(screen.getByTitle("10:00 Revisão do plano")).toBeInTheDocument();
  });

  it("a agenda agrupa os eventos por dia", async () => {
    renderTela(<Calendario mes="2026-12" eventos={eventos} hoje="2026-12-30" />);

    await userEvent.click(screen.getByRole("tab", { name: "Agenda" }));

    expect(screen.getByText("Hoje · 30 de dezembro")).toBeInTheDocument();
    expect(screen.getByText("Revisão do plano")).toBeInTheDocument();
    expect(screen.getByText("Reunião")).toBeInTheDocument();
  });
});

describe("Calendario — teclado na grade do mês (#170)", () => {
  const montar = () => renderTela(<Calendario mes="2026-12" eventos={eventos} hoje="2026-12-29" />);

  it("cada dia é um botão e só o dia escolhido entra na ordem do Tab", () => {
    const { container } = montar();
    const celulas = [...container.querySelectorAll<HTMLElement>("[data-dia]")];
    expect(celulas.length).toBeGreaterThan(27);
    expect(celulas.every((c) => c.getAttribute("role") === "button")).toBe(true);

    const selecionado = container.querySelector<HTMLElement>('[data-dia="2026-12-29"]')!;
    expect(selecionado).toHaveAttribute("tabindex", "0");
    expect(celulas.filter((c) => c.getAttribute("tabindex") === "0")).toHaveLength(1);
  });

  it("as setas andam um dia e uma semana, com o foco junto", () => {
    const { container } = montar();
    const dia = container.querySelector<HTMLElement>('[data-dia="2026-12-29"]')!;
    dia.focus();

    fireEvent.keyDown(dia, { key: "ArrowRight" });
    expect(document.activeElement).toBe(container.querySelector('[data-dia="2026-12-30"]'));

    // A grade termina na última semana do mês (2 de janeiro de 2027), então a
    // seta para baixo no dia 30 para no último dia em vez de abrir uma semana
    // a mais.
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowDown" });
    expect(document.activeElement).toBe(container.querySelector('[data-dia="2027-01-02"]'));

    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowUp" });
    expect(document.activeElement).toBe(container.querySelector('[data-dia="2026-12-26"]'));
  });

  it("Home e End vão ao começo e ao fim da semana", () => {
    const { container } = montar();
    const dia = container.querySelector<HTMLElement>('[data-dia="2026-12-29"]')!;
    dia.focus();

    fireEvent.keyDown(dia, { key: "Home" });
    const inicio = document.activeElement as HTMLElement;
    expect(inicio.dataset.dia).toBe("2026-12-27");

    fireEvent.keyDown(inicio, { key: "End" });
    expect((document.activeElement as HTMLElement).dataset.dia).toBe("2027-01-02");
  });

  it("Enter escolhe o dia que está com o foco", () => {
    const { container } = montar();
    const dia = container.querySelector<HTMLElement>('[data-dia="2026-12-30"]')!;
    dia.focus();

    fireEvent.keyDown(dia, { key: "Enter" });
    expect(container.querySelector('[data-dia="2026-12-30"]')).toHaveAttribute("aria-pressed", "true");
    expect(container.querySelector('[data-dia="2026-12-29"]')).toHaveAttribute("aria-pressed", "false");
  });
});

describe("Calendario — teclado na visão de semana (#170)", () => {
  const montar = async () => {
    const resultado = renderTela(<Calendario mes="2026-12" eventos={eventos} hoje="2026-12-29" />);
    await userEvent.click(screen.getByRole("tab", { name: "Semana" }));
    return resultado;
  };

  it("cada dia da semana é um botão e só o escolhido entra na ordem do Tab", async () => {
    const { container } = await montar();
    const celulas = [...container.querySelectorAll<HTMLElement>("[data-dia]")];
    expect(celulas).toHaveLength(7);
    expect(celulas.every((c) => c.getAttribute("role") === "button")).toBe(true);
    // O nome acessível vem do conteúdo (número do dia + títulos), não de um
    // `aria-label`: rótulo à mão não continha o texto visível e reprovava
    // WCAG 2.5.3 com o mês cheio.
    expect(celulas.every((c) => !c.hasAttribute("aria-label"))).toBe(true);

    // O nome acessível é o que a célula mostra: o número do dia e os títulos.
    // É isso que a regra de rótulo exige, e é o que um leitor de tela anuncia.
    const hoje = container.querySelector<HTMLElement>('[data-dia="2026-12-30"]')!;
    expect(hoje).toHaveAccessibleName(/30[\s\S]*Revisão do plano/);

    const selecionado = container.querySelector<HTMLElement>('[data-dia="2026-12-29"]')!;
    expect(selecionado).toHaveAttribute("tabindex", "0");
    expect(celulas.filter((c) => c.getAttribute("tabindex") === "0")).toHaveLength(1);
  });

  it("as setas andam um dia e Home/End vão às pontas da semana", async () => {
    const { container } = await montar();
    const dia = container.querySelector<HTMLElement>('[data-dia="2026-12-29"]')!;
    dia.focus();

    fireEvent.keyDown(dia, { key: "ArrowRight" });
    expect(document.activeElement).toBe(container.querySelector('[data-dia="2026-12-30"]'));

    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(container.querySelector('[data-dia="2026-12-29"]'));

    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Home" });
    // A semana começa no domingo, como a fileira de dias do topo.
    expect((document.activeElement as HTMLElement).dataset.dia).toBe("2026-12-27");

    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "End" });
    expect((document.activeElement as HTMLElement).dataset.dia).toBe("2027-01-02");
  });

  it("as setas para cima e para baixo andam uma semana, como no mês", async () => {
    const { container } = await montar();
    const dia = container.querySelector<HTMLElement>('[data-dia="2026-12-29"]')!;
    dia.focus();

    fireEvent.keyDown(dia, { key: "ArrowDown" });
    // A semana visível é a do dia escolhido: descer uma semana troca os sete
    // dias por 3 a 9 de janeiro.
    await waitFor(() => expect(container.querySelector('[data-dia="2027-01-05"]')).toBeTruthy());
    expect(document.activeElement).toBe(container.querySelector('[data-dia="2027-01-05"]'));

    fireEvent.keyDown(document.activeElement as HTMLElement, { key: "ArrowUp" });
    await waitFor(() => expect(container.querySelector('[data-dia="2026-12-29"]')).toBeTruthy());
  });

  it("Enter escolhe o dia da semana que está com o foco", async () => {
    const { container } = await montar();
    const dia = container.querySelector<HTMLElement>('[data-dia="2026-12-31"]')!;
    dia.focus();

    fireEvent.keyDown(dia, { key: "Enter" });
    expect(container.querySelector('[data-dia="2026-12-31"]')).toHaveAttribute("aria-pressed", "true");
    expect(container.querySelector('[data-dia="2026-12-29"]')).toHaveAttribute("aria-pressed", "false");
  });
});

describe("Calendario — agenda como lista (#170)", () => {
  it("a agenda é uma lista com um item por dia", async () => {
    renderTela(<Calendario mes="2026-12" eventos={eventos} hoje="2026-12-30" />);
    await userEvent.click(screen.getByRole("tab", { name: "Agenda" }));

    const lista = screen.getByRole("list", { name: "Agenda" });
    const itens = within(lista).getAllByRole("listitem");
    expect(itens.length).toBeGreaterThan(0);
    // Os eventos continuam dentro dos itens, agora como itens de lista.
    expect(within(lista).getByText("Revisão do plano")).toBeInTheDocument();
  });
});

/**
 * Estado de erro da tela (#169).
 *
 * A regra é a mesma de Tarefas e Projetos: o cabeçalho fica e o aviso entra no
 * lugar do conteúdo. Antes o `EstadoDaTela` trocava a tela inteira e sumiam
 * título, filtros e ações.
 */
describe("Calendario — falha sem dado", () => {
  it("mantém o cabeçalho e põe o aviso no lugar do conteúdo", () => {
    renderTela(<Calendario eventos={[]} falha aoTentarDeNovo={() => undefined} />);

    expect(screen.getByRole("heading", { name: texto("calendario.titulo") })).toBeInTheDocument();
    expect(screen.getByText(texto("comum.telaIndisponivel"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: texto("comum.tentarDeNovo") })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: texto("calendario.acoes") })).toBeInTheDocument();
  });
});
