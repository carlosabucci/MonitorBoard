/**
 * Arrastar e soltar no quadro (#56).
 *
 * O que dá para provar em jsdom: as classes de estado, os dados do arraste e o
 * caminho por teclado. O arraste do mouse em si (e o blur do cartão levantando)
 * só em navegador — está no print do catálogo.
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CartaoKanban, ColunaKanban } from "@monitorboard/ui-kit";

const cartao = (extra: Partial<Parameters<typeof CartaoKanban>[0]> = {}) => (
  <CartaoKanban titulo="Backend júnior (Rust)" meta="12 candidatos · remoto" {...extra} />
);

describe("CartaoKanban arrastável", () => {
  it("sem id não arrasta e não entra na ordem de tabulação", () => {
    render(cartao());
    const el = screen.getByText("Backend júnior (Rust)").closest(".mb-kanban-cartao") as HTMLElement;
    expect(el.getAttribute("draggable")).not.toBe("true");
    expect(el.getAttribute("tabindex")).toBeNull();
  });

  it("com id arrasta, entra na tabulação e põe o id no arraste", () => {
    render(cartao({ id: "k1" }));
    const el = screen.getByText("Backend júnior (Rust)").closest(".mb-kanban-cartao") as HTMLElement;
    expect(el.getAttribute("draggable")).toBe("true");
    expect(el.getAttribute("tabindex")).toBe("0");

    const dados = new Map<string, string>();
    fireEvent.dragStart(el, {
      dataTransfer: {
        setData: (chave: string, valor: string) => dados.set(chave, valor),
        effectAllowed: "",
      },
    });
    expect(dados.get("text/plain")).toBe("k1");
    expect(el.className).toContain("mb-kanban-cartao--arrastando");
  });

  it("espaço pega o cartão e as setas movem uma coluna", () => {
    const aoMover = vi.fn();
    render(cartao({ id: "k1", aoMover }));
    const el = screen.getByText("Backend júnior (Rust)").closest(".mb-kanban-cartao") as HTMLElement;

    fireEvent.keyDown(el, { key: " " });
    expect(el.className).toContain("mb-kanban-cartao--arrastando");

    fireEvent.keyDown(el, { key: "ArrowRight" });
    expect(aoMover).toHaveBeenCalledWith("k1", 1);
    expect(el.className).not.toContain("mb-kanban-cartao--arrastando");
  });

  it("sem ter pego, as setas não movem", () => {
    const aoMover = vi.fn();
    render(cartao({ id: "k1", aoMover }));
    const el = screen.getByText("Backend júnior (Rust)").closest(".mb-kanban-cartao") as HTMLElement;
    fireEvent.keyDown(el, { key: "ArrowLeft" });
    expect(aoMover).not.toHaveBeenCalled();
  });
});

describe("ColunaKanban como destino", () => {
  it("sem aoReceber não é zona de destino", () => {
    render(<ColunaKanban titulo="Triagem" contagem={0} vazio="vazio" />);
    const coluna = screen.getByText("Triagem").closest(".mb-kanban-coluna") as HTMLElement;
    expect(coluna.className).not.toContain("mb-kanban-coluna--alvo");
  });

  it("com aoReceber recebe o id solto e destaca a coluna", () => {
    const aoReceber = vi.fn();
    render(
      <ColunaKanban titulo="Triagem" contagem={0} vazio="vazio" aoReceber={aoReceber}>
        {cartao({ id: "k1" })}
      </ColunaKanban>
    );
    const coluna = screen.getByText("Triagem").closest(".mb-kanban-coluna") as HTMLElement;
    fireEvent.dragOver(coluna, { dataTransfer: { dropEffect: "move" } });
    expect(coluna.className).toContain("mb-kanban-coluna--alvo");
    fireEvent.drop(coluna, { dataTransfer: { getData: () => "k1" } });
    expect(aoReceber).toHaveBeenCalledWith("k1");
    expect(coluna.className).not.toContain("mb-kanban-coluna--alvo");
  });
});
