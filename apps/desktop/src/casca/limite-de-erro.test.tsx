import { Suspense, lazy } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LimiteDeErro } from "./LimiteDeErro";

function Explode(): never {
  throw new Error("quebrou de propósito");
}

describe("LimiteDeErro", () => {
  beforeEach(() => {
    // O React imprime o erro da árvore no console; o teste não precisa do ruído.
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("mostra o aviso no lugar da tela que quebrou", () => {
    render(
      <LimiteDeErro nome="Feedback">
        <Explode />
      </LimiteDeErro>,
    );
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("Não foi possível abrir Feedback")).toBeInTheDocument();
  });

  it("não derruba o que está fora dele", () => {
    render(
      <>
        <nav>navegação</nav>
        <LimiteDeErro nome="Feedback">
          <Explode />
        </LimiteDeErro>
      </>,
    );
    // O caso real: a tela quebrava e a barra lateral ia junto.
    expect(screen.getByText("navegação")).toBeInTheDocument();
  });

  it("pega o chunk que não carrega, que foi como o Feedback caiu", async () => {
    const Tela = lazy(() => Promise.reject(new Error("chunk em 404")));
    render(
      <LimiteDeErro nome="Feedback">
        <Suspense fallback={<span>carregando</span>}>
          <Tela />
        </Suspense>
      </LimiteDeErro>,
    );
    expect(await screen.findByRole("alert")).toBeInTheDocument();
  });

  it("volta a montar o conteúdo quando a pessoa tenta de novo", () => {
    let quebrar = true;
    function AsVezes() {
      if (quebrar) throw new Error("primeira vez");
      return <span>conteúdo de volta</span>;
    }
    render(
      <LimiteDeErro nome="Feedback">
        <AsVezes />
      </LimiteDeErro>,
    );
    quebrar = false;
    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(screen.getByText("conteúdo de volta")).toBeInTheDocument();
  });
});
