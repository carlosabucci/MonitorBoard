import { describe, expect, it } from "vitest";
import { filtrarComandos, type Comando } from "./comandos";

const comando = (id: string, titulo: string, grupo: string): Comando => ({
  id,
  titulo,
  grupo,
  executar: () => {},
});

const LISTA = [
  comando("nav-todo", "Tarefas", "Navegar"),
  comando("nav-config", "Configurações", "Navegar"),
  comando("nova-tarefa", "Nova tarefa", "Criar"),
  comando("nav-equipe", "Equipe", "Navegar"),
];

describe("filtro da paleta (#869)", () => {
  it("busca vazia mostra tudo, na ordem publicada", () => {
    expect(filtrarComandos(LISTA, "").map((c) => c.id)).toEqual(LISTA.map((c) => c.id));
    expect(filtrarComandos(LISTA, "   ").map((c) => c.id)).toEqual(LISTA.map((c) => c.id));
  });

  it("casa pelo título, sem ligar para maiúscula", () => {
    expect(filtrarComandos(LISTA, "TAREFA").map((c) => c.id)).toEqual(["nav-todo", "nova-tarefa"]);
  });

  it("casa sem acento: configuracoes acha Configurações", () => {
    expect(filtrarComandos(LISTA, "configuracoes").map((c) => c.id)).toEqual(["nav-config"]);
  });

  it("casa pelo grupo, então 'criar' acha o comando de criar", () => {
    expect(filtrarComandos(LISTA, "criar").map((c) => c.id)).toEqual(["nova-tarefa"]);
  });

  it("sem resultado é lista vazia, não erro", () => {
    expect(filtrarComandos(LISTA, "xilofone")).toEqual([]);
  });
});
