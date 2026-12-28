import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { anunciar } from "./anunciar";
import { useReducedMotion } from "./useReducedMotion";
import { useRovingTabIndex } from "./useRovingTabIndex";

function Lista({ total = 3, circular = true }: { total?: number; circular?: boolean }) {
  const { onKeyDown, propsDoItem } = useRovingTabIndex({ total, circular });
  return (
    <div role="toolbar" aria-label="Ações" onKeyDown={onKeyDown}>
      {Array.from({ length: total }, (_, i) => (
        <button key={i} {...propsDoItem(i)}>
          Item {i + 1}
        </button>
      ))}
    </div>
  );
}

describe("useRovingTabIndex", () => {
  it("só o item atual entra na ordem de tabulação", () => {
    render(<Lista />);
    const itens = screen.getAllByRole("button");
    expect(itens[0]).toHaveAttribute("tabindex", "0");
    expect(itens[1]).toHaveAttribute("tabindex", "-1");
    expect(itens[2]).toHaveAttribute("tabindex", "-1");
  });

  it("seta para baixo anda e dá a volta no fim", async () => {
    render(<Lista />);
    const itens = screen.getAllByRole("button");
    itens[0].focus();
    await userEvent.keyboard("{ArrowDown}");
    await waitFor(() => expect(itens[1]).toHaveFocus());
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    await waitFor(() => expect(itens[0]).toHaveFocus());
    expect(itens[0]).toHaveAttribute("tabindex", "0");
  });

  it("sem circular, para no último", async () => {
    render(<Lista circular={false} />);
    const itens = screen.getAllByRole("button");
    itens[0].focus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{ArrowDown}");
    await waitFor(() => expect(itens[2]).toHaveFocus());
    expect(itens[2]).toHaveAttribute("tabindex", "0");
  });

  it("Home e End vão para as pontas", async () => {
    render(<Lista />);
    const itens = screen.getAllByRole("button");
    itens[1].focus();
    await userEvent.keyboard("{End}");
    await waitFor(() => expect(itens[2]).toHaveFocus());
    await userEvent.keyboard("{Home}");
    await waitFor(() => expect(itens[0]).toHaveFocus());
  });
});

describe("useReducedMotion", () => {
  const original = window.matchMedia;

  function Componente() {
    return <p>{useReducedMotion() ? "reduzido" : "normal"}</p>;
  }

  afterEach(() => {
    window.matchMedia = original;
  });

  it("lê a preferência do sistema", () => {
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({
      matches: true,
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    render(<Componente />);
    expect(screen.getByText("reduzido")).toBeInTheDocument();
  });

  it("acompanha a mudança de preferência", async () => {
    let aoMudar: ((e: { matches: boolean }) => void) | undefined;
    window.matchMedia = vi.fn().mockImplementation((q: string) => ({
      matches: false,
      media: q,
      addEventListener: (_: string, cb: (e: { matches: boolean }) => void) => {
        aoMudar = cb;
      },
      removeEventListener: vi.fn(),
    }));
    render(<Componente />);
    expect(screen.getByText("normal")).toBeInTheDocument();
    aoMudar?.({ matches: true });
    await waitFor(() => expect(screen.getByText("reduzido")).toBeInTheDocument());
  });
});

describe("anunciar", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
  });

  it("escreve numa região aria-live educada", async () => {
    anunciar("3 tarefas movidas");
    await waitFor(() => {
      const regiao = document.querySelector('[aria-live="polite"]');
      expect(regiao).not.toBeNull();
      expect(regiao?.textContent).toBe("3 tarefas movidas");
    });
  });

  it("prioridade assertive usa outra região", async () => {
    anunciar("Falha ao salvar", "assertive");
    await waitFor(() => {
      expect(document.querySelector('[aria-live="assertive"]')?.textContent).toBe("Falha ao salvar");
    });
    expect(document.querySelector('[aria-live="polite"]')).toBeNull();
  });

  it("reaproveita a mesma região entre anúncios", async () => {
    anunciar("primeiro");
    await waitFor(() => expect(document.querySelectorAll('[aria-live="polite"]')).toHaveLength(1));
    anunciar("segundo");
    await waitFor(() => expect(document.querySelector('[aria-live="polite"]')?.textContent).toBe("segundo"));
    expect(document.querySelectorAll('[aria-live="polite"]')).toHaveLength(1);
  });
});
