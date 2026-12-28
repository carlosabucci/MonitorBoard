import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { describe, expect, it } from "vitest";
import { ToastProvider, useToast } from "./Toast";

function Disparador({ tom, duracao }: { tom?: "info" | "success" | "danger"; duracao?: number }) {
  const { show } = useToast();
  return (
    <button type="button" onClick={() => show({ title: "Tarefa criada", description: "Ela já aparece na lista.", tone: tom, duration: duracao })}>
      Disparar
    </button>
  );
}

function montar(props: { tom?: "info" | "success" | "danger"; duracao?: number } = {}) {
  return render(
    <ToastProvider>
      <Disparador {...props} />
    </ToastProvider>,
  );
}

describe("Toast", () => {
  it("mostra o aviso com título e descrição", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Disparar" }));
    expect(await screen.findByText("Tarefa criada")).toBeInTheDocument();
    expect(screen.getByText("Ela já aparece na lista.")).toBeInTheDocument();
  });

  it("usa uma única região viva para a fila", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Disparar" }));
    await screen.findByText("Tarefa criada");
    expect(screen.getAllByRole("region", { name: "Avisos" })).toHaveLength(1);
  });

  it("danger usa role=alert e não some sozinho", async () => {
    montar({ tom: "danger", duracao: 30 });
    await userEvent.click(screen.getByRole("button", { name: "Disparar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Tarefa criada");
    // Espera mais que a duração pedida: erro não sai sem ação do usuário.
    await new Promise((r) => setTimeout(r, 200));
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("info some sozinho depois da duração", async () => {
    montar({ tom: "info", duracao: 30 });
    await userEvent.click(screen.getByRole("button", { name: "Disparar" }));
    await screen.findByText("Tarefa criada");
    await waitFor(() => expect(screen.queryByText("Tarefa criada")).not.toBeInTheDocument(), { timeout: 2000 });
  });

  it("sai por cima antes de deixar a fila, em vez de sumir no corte", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Disparar" }));
    await screen.findByText("Tarefa criada");
    await userEvent.click(screen.getByRole("button", { name: "Fechar aviso" }));

    // Ainda está no DOM, marcado como saindo: é a animação de saída.
    const saindo = await screen.findByText("Tarefa criada");
    expect(saindo.closest(".mb-toast")).toHaveAttribute("data-saindo", "true");
    expect(saindo.closest(".mb-toast")).toHaveAttribute("aria-hidden", "true");

    // E depois da animação sai de verdade.
    await waitFor(() => expect(screen.queryByText("Tarefa criada")).not.toBeInTheDocument(), { timeout: 2000 });
  });

  it("o botão de fechar tira o aviso", async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Disparar" }));
    await screen.findByText("Tarefa criada");
    await userEvent.click(screen.getByRole("button", { name: "Fechar aviso" }));
    await waitFor(() => expect(screen.queryByText("Tarefa criada")).not.toBeInTheDocument());
  });

  it("useToast fora do provider falha com mensagem clara", () => {
    const semProvider = () => render(<Disparador />);
    expect(semProvider).toThrow(/ToastProvider/);
  });

  it("sem violação séria de acessibilidade com aviso na tela", async () => {
    const { container } = montar();
    await userEvent.click(screen.getByRole("button", { name: "Disparar" }));
    await screen.findByText("Tarefa criada");
    const resultado = await axe.run(container);
    const serias = resultado.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(serias, serias.map((v) => v.id).join(", ")).toHaveLength(0);
  });
});
