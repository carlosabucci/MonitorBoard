/**
 * Foco ao trocar de tela (#170).
 *
 * O que dá para provar em jsdom: o alvo do foco depois da troca. A ordem do Tab
 * inteira e o anel de foco só em navegador — o anel tem teste próprio em
 * `foco.test.ts` do ui-kit e no CSS do app.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { focarTelaAtiva, focarTelaQuandoMontar } from "./foco-tela";

function montarTela(comTitulo = true): HTMLElement {
  const raiz = document.createElement("div");
  const ativa = document.createElement("div");
  ativa.className = "page active";
  if (comTitulo) {
    const titulo = document.createElement("h1");
    titulo.textContent = "Tarefas";
    // O cabeçalho do kit marca o título assim: focável por programa, fora da
    // ordem do Tab.
    titulo.tabIndex = -1;
    ativa.appendChild(titulo);
  }
  raiz.appendChild(ativa);
  document.body.appendChild(raiz);
  return raiz;
}

describe("foco da tela ativa", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("foca o título da tela ativa", () => {
    const raiz = montarTela();
    const titulo = raiz.querySelector("h1")!;
    expect(focarTelaAtiva(raiz)).toBe(titulo);
    expect(document.activeElement).toBe(titulo);
  });

  it("sem título, foca o contêiner da tela e o deixa focável por programa", () => {
    const raiz = montarTela(false);
    const ativa = raiz.querySelector<HTMLElement>(".page.active")!;
    expect(focarTelaAtiva(raiz)).toBe(ativa);
    expect(document.activeElement).toBe(ativa);
    expect(ativa.getAttribute("tabindex")).toBe("-1");
  });

  it("sem tela ativa não rouba o foco de ninguém", () => {
    const raiz = document.createElement("div");
    document.body.appendChild(raiz);
    expect(focarTelaAtiva(raiz)).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it("espera o título montar (a tela carrega depois da primeira visita)", () => {
    const raiz = montarTela(false);
    const ativa = raiz.querySelector<HTMLElement>(".page.active")!;
    focarTelaQuandoMontar(raiz);

    // Ainda no primeiro quadro: nada focado.
    expect(document.activeElement).toBe(document.body);

    // O título chega no quadro seguinte, como o chunk da tela.
    const titulo = document.createElement("h1");
    titulo.tabIndex = -1;
    ativa.appendChild(titulo);
    vi.advanceTimersByTime(80);

    expect(document.activeElement).toBe(titulo);
  });

  it("sem título nenhum, cai no contêiner em vez de deixar o foco na lateral", () => {
    const raiz = montarTela(false);
    const ativa = raiz.querySelector<HTMLElement>(".page.active")!;
    focarTelaQuandoMontar(raiz);
    vi.advanceTimersByTime(2000);
    expect(document.activeElement).toBe(ativa);
  });

  it("cancelar impede que a tela anterior receba o foco depois", () => {
    const raiz = montarTela(false);
    const ativa = raiz.querySelector<HTMLElement>(".page.active")!;
    const cancelar = focarTelaQuandoMontar(raiz);
    cancelar();

    const titulo = document.createElement("h1");
    titulo.tabIndex = -1;
    ativa.appendChild(titulo);
    vi.advanceTimersByTime(2000);

    expect(document.activeElement).toBe(document.body);
  });

  it("ignora o título de uma tela que não está ativa", () => {
    const raiz = document.createElement("div");
    const inativa = document.createElement("div");
    inativa.className = "page";
    const tituloInativo = document.createElement("h1");
    tituloInativo.tabIndex = -1;
    inativa.appendChild(tituloInativo);
    raiz.appendChild(inativa);
    document.body.appendChild(raiz);

    expect(focarTelaAtiva(raiz)).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });
});
