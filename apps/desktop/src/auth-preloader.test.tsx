import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AuthSuccessPreloader } from "./AuthScreen";

/**
 * O preloader do login: as dez buscas do painel antes de liberar o acesso.
 *
 * A etapa pendente virou barra de shimmer (o que ainda não carregou não tem o
 * que dizer); a etapa atual e as concluídas continuam com texto. O rótulo
 * permanece no DOM para o leitor de tela em todos os casos.
 */
describe("AuthSuccessPreloader", () => {
  it("mostra as etapas pendentes como barra, com o rótulo só para o leitor de tela", () => {
    const { container } = render(<AuthSuccessPreloader onReady={() => {}} />);

    const passos = container.querySelectorAll(".auth-preload-step");
    expect(passos.length).toBe(10);

    const barras = container.querySelectorAll('[role="status"].mb-shimmer');
    expect(barras.length).toBeGreaterThan(0);
    expect(barras.length).toBeLessThanOrEqual(10);

    // O rótulo da etapa pendente continua acessível, escondido visualmente.
    const oculto = container.querySelector(".mb-oculto");
    expect(oculto?.textContent?.length).toBeGreaterThan(0);
  });

  it("anuncia o preparo com a barra de progresso", () => {
    render(<AuthSuccessPreloader onReady={() => {}} />);
    expect(screen.getByText(/%$/)).toBeTruthy();
  });
});
