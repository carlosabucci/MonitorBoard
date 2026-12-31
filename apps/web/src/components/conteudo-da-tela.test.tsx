/**
 * O conteúdo de uma tela que sabe falhar (#169).
 *
 * A regra tem três estados, e o terceiro é o que faltava: falha sem dado troca o
 * conteúdo pelo aviso, falha **com** dado mantém o conteúdo e avisa por cima.
 * Antes desse terceiro estado, a tela mostrava o número velho com cara de fresco
 * e nada dizia que a última busca tinha falhado.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { texto } from "@monitorboard/i18n";
import { describe, expect, it, vi } from "vitest";
import { ConteudoDaTela } from "./conteudo-da-tela";

function montar(props: Partial<Parameters<typeof ConteudoDaTela>[0]> = {}) {
  return render(
    <ConteudoDaTela falha={false} vazio={false} {...props}>
      <p>conteúdo da tela</p>
    </ConteudoDaTela>,
  );
}

describe("ConteudoDaTela", () => {
  it("sem falha, só o conteúdo, sem aviso nenhum", () => {
    montar();

    expect(screen.getByText("conteúdo da tela")).toBeInTheDocument();
    expect(screen.queryByText(texto("comum.telaIndisponivel"))).not.toBeInTheDocument();
    expect(screen.queryByText(texto("comum.apiIndisponivel"))).not.toBeInTheDocument();
  });

  it("falha sem nenhum dado troca o conteúdo pelo aviso da tela", () => {
    montar({ falha: true, vazio: true });

    expect(screen.getByText(texto("comum.telaIndisponivel"))).toBeInTheDocument();
    expect(screen.queryByText("conteúdo da tela")).not.toBeInTheDocument();
  });

  it("falha com dado na mão mantém o conteúdo e põe a faixa no topo", () => {
    montar({ falha: true });

    expect(screen.getByText("conteúdo da tela")).toBeInTheDocument();
    expect(screen.getByText(texto("comum.apiIndisponivel"))).toBeInTheDocument();
    // O texto de "esta tela não carregou" é do outro estado: aqui a tela está na
    // frente do usuário, o que falhou foi a busca.
    expect(screen.queryByText(texto("comum.telaIndisponivel"))).not.toBeInTheDocument();
  });

  it("a faixa é uma região de status só, para não anunciar em dobro", () => {
    montar({ falha: true });

    expect(screen.getAllByRole("status")).toHaveLength(1);
  });

  it("o aviso inteiro também é uma região de status só", () => {
    montar({ falha: true, vazio: true });

    expect(screen.getAllByRole("status")).toHaveLength(1);
  });

  it("tentar de novo, na faixa, chama quem recarrega a busca", async () => {
    const tentar = vi.fn();
    montar({ falha: true, aoTentarDeNovo: tentar });

    await userEvent.click(screen.getByRole("button", { name: texto("comum.tentarDeNovo") }));

    expect(tentar).toHaveBeenCalledTimes(1);
  });

  it("sem quem recarregar, o botão existe e não derruba a tela", async () => {
    montar({ falha: true });

    await userEvent.click(screen.getByRole("button", { name: texto("comum.tentarDeNovo") }));

    expect(screen.getByText(texto("comum.apiIndisponivel"))).toBeInTheDocument();
    expect(screen.getByText("conteúdo da tela")).toBeInTheDocument();
  });
});
