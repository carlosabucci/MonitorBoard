import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { type Aba, Tabs } from "./Tabs";

const abas: Aba[] = [
  { value: "todas", label: "Todas", count: 12 },
  { value: "abertas", label: "Abertas" },
  { value: "concluidas", label: "Concluídas" },
];

function Controlado({ variant }: { variant?: "underline" | "pill" }) {
  const [valor, setValor] = useState("todas");
  return (
    <Tabs
      value={valor}
      onValueChange={setValor}
      tabs={abas}
      variant={variant}
      rotulo="Filtro de tarefas"
    />
  );
}

/** Simula uma faixa com conteúdo escondido: jsdom não calcula layout. */
function comRolagem(excesso: number, posicao: number) {
  const faixa = document.querySelector<HTMLElement>(".mb-tabs");
  if (!faixa) throw new Error("faixa de abas não encontrada");
  Object.defineProperty(faixa, "scrollWidth", { configurable: true, value: 600 });
  Object.defineProperty(faixa, "clientWidth", { configurable: true, value: 600 - excesso });
  Object.defineProperty(faixa, "scrollLeft", { configurable: true, value: posicao });
  fireEvent.scroll(faixa);
  return faixa;
}

describe("Tabs", () => {
  it("marca a aba ativa e expõe as outras como não selecionadas", () => {
    render(<Controlado />);
    expect(screen.getByRole("tab", { name: /Todas/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Abertas" })).toHaveAttribute("aria-selected", "false");
  });

  it("o conjunto tem nome acessível", () => {
    render(<Controlado />);
    expect(screen.getByRole("tablist", { name: "Filtro de tarefas" })).toBeInTheDocument();
  });

  it("clique troca a aba", async () => {
    render(<Controlado />);
    await userEvent.click(screen.getByRole("tab", { name: "Abertas" }));
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Abertas" })).toHaveAttribute("aria-selected", "true"),
    );
  });

  it("mostra o contador", () => {
    render(<Controlado />);
    expect(screen.getByText("12")).toBeInTheDocument();
  });

  it("seta para a direita troca a aba e mantém um ponto de tabulação", async () => {
    render(<Controlado />);
    const primeira = screen.getByRole("tab", { name: /Todas/ });
    primeira.focus();
    expect(primeira).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { name: "Abertas" })).toHaveAttribute("tabindex", "-1");
    await userEvent.keyboard("{ArrowRight}");
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Abertas" })).toHaveAttribute("aria-selected", "true"),
    );
    expect(screen.getByRole("tab", { name: "Abertas" })).toHaveAttribute("tabindex", "0");
  });

  it("aba desabilitada não responde ao clique", async () => {
    const onValueChange = vi.fn();
    render(
      <Tabs
        value="a"
        onValueChange={onValueChange}
        tabs={[
          { value: "a", label: "Ativa" },
          { value: "b", label: "Bloqueada", desabilitada: true },
        ]}
      />,
    );
    await userEvent.click(screen.getByRole("tab", { name: "Bloqueada" }));
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("a variante pill entra na classe", () => {
    const { container } = render(<Controlado variant="pill" />);
    expect(container.querySelector(".mb-tabs")?.className).toContain("mb-tabs--pill");
  });

  it("oito abas continuam numa faixa só, que rola em vez de quebrar linha", () => {
    const muitas: Aba[] = Array.from({ length: 8 }, (_, i) => ({
      value: `aba-${i}`,
      label: `Aba ${i}`,
    }));
    const { container } = render(
      <Tabs value="aba-0" onValueChange={vi.fn()} tabs={muitas} rotulo="Oito abas" />,
    );
    expect(screen.getAllByRole("tab")).toHaveLength(8);
    const faixa = container.querySelector<HTMLElement>(".mb-tabs");
    expect(faixa?.className).toContain("mb-tabs");
    // A caixa é quem carrega o estado de rolagem da faixa.
    expect(container.querySelector(".mb-tabs-caixa")).toHaveAttribute("data-rolagem", "nenhuma");
  });

  it("a borda desbota do lado que ainda tem aba escondida", async () => {
    const { container } = render(<Controlado />);
    const caixa = container.querySelector(".mb-tabs-caixa");

    comRolagem(200, 0);
    await waitFor(() => expect(caixa).toHaveAttribute("data-rolagem", "inicio"));

    comRolagem(200, 100);
    await waitFor(() => expect(caixa).toHaveAttribute("data-rolagem", "meio"));

    comRolagem(200, 200);
    await waitFor(() => expect(caixa).toHaveAttribute("data-rolagem", "fim"));
  });

  it("sem conteúdo escondido, nenhuma borda desbota", async () => {
    const { container } = render(<Controlado />);
    const caixa = container.querySelector(".mb-tabs-caixa");
    comRolagem(0, 0);
    await waitFor(() => expect(caixa).toHaveAttribute("data-rolagem", "nenhuma"));
  });

  it("sem violação séria de acessibilidade", async () => {
    const { container } = render(
      <div className="mb-ui">
        <Controlado />
      </div>,
    );
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    );
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
  });
});
