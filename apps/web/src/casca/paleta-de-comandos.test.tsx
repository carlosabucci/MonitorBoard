/**
 * Paleta de comandos (#869): o que dá para provar em jsdom.
 *
 * Abre com o atalho, filtra enquanto digita, executa com Enter, fecha com Esc e
 * devolve o foco para quem abriu. O que é visual (posição do painel, sombra)
 * não é assunto deste teste.
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import type { Comando } from "./comandos";
import { PaletaDeComandos } from "./PaletaDeComandos";
import { useAtalhoDaPaleta } from "./use-atalho-da-paleta";

/** A paleta como o app monta: um botão abre, o atalho abre, Esc fecha. */
function Cenario({ comandos }: { comandos: Comando[] }) {
  const [aberta, setAberta] = useState(false);
  useAtalhoDaPaleta(() => setAberta(true));

  return (
    <>
      <button type="button" onClick={() => setAberta(true)}>
        Abrir paleta
      </button>
      <PaletaDeComandos aberta={aberta} comandos={comandos} aoFechar={() => setAberta(false)} />
    </>
  );
}

const executados: string[] = [];
const comando = (id: string, titulo: string, grupo = "Navegar"): Comando => ({
  id,
  titulo,
  grupo,
  atalho: id === "nav-todo" ? "G T" : undefined,
  executar: () => executados.push(id),
});

const COMANDOS = [
  comando("nav-todo", "Tarefas"),
  comando("nav-equipe", "Equipe"),
  comando("nova-tarefa", "Nova tarefa", "Criar"),
];

describe("Paleta de comandos", () => {
  it("abre com Ctrl+K e fecha com Esc", async () => {
    const usuario = userEvent.setup();
    render(<Cenario comandos={COMANDOS} />);

    await usuario.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog", { name: "Paleta de comandos" })).toBeTruthy();

    await usuario.keyboard("{Escape}");
    // A saída leva 140ms (o painel desce e some); o diálogo sai depois disso.
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("filtra enquanto digita e anuncia quantos sobraram", async () => {
    const usuario = userEvent.setup();
    render(<Cenario comandos={COMANDOS} />);
    await usuario.click(screen.getByRole("button", { name: "Abrir paleta" }));

    await usuario.type(screen.getByRole("combobox", { name: "Buscar comando" }), "tarefa");

    // Desde #873 o grupo é um rótulo acima da seção, não texto dentro da linha,
    // então cada opção carrega só o título e o atalho.
    const opcoes = screen.getAllByRole("option");
    expect(opcoes.map((o) => o.textContent)).toEqual(["TarefasG T", "Nova tarefa"]);
    expect(screen.getByText("2 comandos")).toBeTruthy();
  });

  it("executa o comando destacado com Enter", async () => {
    const usuario = userEvent.setup();
    executados.length = 0;
    render(<Cenario comandos={COMANDOS} />);
    await usuario.click(screen.getByRole("button", { name: "Abrir paleta" }));

    await usuario.keyboard("{ArrowDown}{Enter}");

    expect(executados).toEqual(["nav-equipe"]);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("a seta para cima volta do primeiro para o último", async () => {
    const usuario = userEvent.setup();
    executados.length = 0;
    render(<Cenario comandos={COMANDOS} />);
    await usuario.click(screen.getByRole("button", { name: "Abrir paleta" }));

    await usuario.keyboard("{ArrowUp}{Enter}");

    expect(executados).toEqual(["nova-tarefa"]);
  });

  it("sem resultado diz isso em vez de lista vazia muda", async () => {
    const usuario = userEvent.setup();
    render(<Cenario comandos={COMANDOS} />);
    await usuario.click(screen.getByRole("button", { name: "Abrir paleta" }));

    await usuario.type(screen.getByRole("combobox"), "xilofone");

    expect(screen.getByText("Nenhum comando encontrado.")).toBeTruthy();
    expect(screen.queryAllByRole("option")).toEqual([]);
  });

  it("devolve o foco para o botão que abriu", async () => {
    const usuario = userEvent.setup();
    render(<Cenario comandos={COMANDOS} />);
    const abridor = screen.getByRole("button", { name: "Abrir paleta" });

    await usuario.click(abridor);
    expect(document.activeElement).toBe(screen.getByRole("combobox"));

    await usuario.keyboard("{Escape}");
    await waitFor(() => expect(document.activeElement).toBe(abridor));
  });

  it("o item destacado é o que o campo aponta em aria-activedescendant", async () => {
    const usuario = userEvent.setup();
    render(<Cenario comandos={COMANDOS} />);
    await usuario.click(screen.getByRole("button", { name: "Abrir paleta" }));

    const campo = screen.getByRole("combobox");
    expect(campo.getAttribute("aria-activedescendant")).toBe("paleta-comando-nav-todo");

    await usuario.keyboard("{ArrowDown}");
    expect(campo.getAttribute("aria-activedescendant")).toBe("paleta-comando-nav-equipe");
  });
});
