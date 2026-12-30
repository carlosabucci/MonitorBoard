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

  it("não vira caixa no layout quando a tela está sã", () => {
    const { container } = render(
      <div style={{ display: "flex" }}>
        <LimiteDeErro nome="Feedback">
          <span>conteúdo</span>
        </LimiteDeErro>
      </div>,
    );
    // O wrapper existe só para o `key` remontar; no layout ele não pode contar,
    // ou a tela perde o `flex: 1` (mesma classe do bug do compositor, #633).
    const wrapper = (container.firstElementChild as HTMLElement).firstElementChild as HTMLElement;
    expect(wrapper.style.display).toBe("contents");
    expect(screen.getByText("conteúdo")).toBeInTheDocument();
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

  it("entrega o erro para o coletor de quem monta", () => {
    // #721: o comentário prometia "log do app" e só havia console.error. Agora
    // quem monta recebe o erro e decide o destino.
    const aoFalhar = vi.fn();
    render(
      <LimiteDeErro nome="Feedback" aoFalhar={aoFalhar}>
        <Explode />
      </LimiteDeErro>,
    );

    expect(aoFalhar).toHaveBeenCalledTimes(1);
    const [erro, info] = aoFalhar.mock.calls[0];
    expect(erro).toBeInstanceOf(Error);
    expect(String(erro.message)).toBe("quebrou de propósito");
    expect(String(info.componentStack ?? "")).toContain("Explode");
  });

  it("copia os detalhes do erro: a tela e a mensagem, para a pessoa poder mandar", async () => {
    const escrever = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText: escrever }, configurable: true });

    render(
      <LimiteDeErro nome="Feedback">
        <Explode />
      </LimiteDeErro>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Copiar detalhes" }));

    await vi.waitFor(() => expect(escrever).toHaveBeenCalled());
    const detalhes = escrever.mock.calls[0][0] as string;
    expect(detalhes).toContain("tela: Feedback");
    expect(detalhes).toContain("quebrou de propósito");
    // O botão confirma que copiou: sem isso a pessoa clica de novo e não sabe.
    expect(await screen.findByRole("button", { name: "Detalhes copiados" })).toBeInTheDocument();
  });
});
