import { describe, expect, it } from "vitest";
import { esquemaListaDeTarefas, esquemaTarefa } from "./api-esquemas";

const tarefa = { id: "t1", title: "Revisar o contrato" };

describe("esquema da tarefa (#836)", () => {
  it("aceita o mínimo que a API manda", () => {
    expect(esquemaTarefa.safeParse(tarefa).success).toBe(true);
  });

  it("aceita os campos opcionais nulos, que é como a API responde", () => {
    const completa = {
      ...tarefa,
      tag: null,
      dueDate: "2026-12-31",
      done: false,
      assignee: { id: "u1", name: "Ana", initials: "AN", avatarGradient: "x" },
      project: null,
    };
    expect(esquemaTarefa.safeParse(completa).success).toBe(true);
  });

  it("recusa tarefa sem id e diz qual campo faltou", () => {
    const resultado = esquemaTarefa.safeParse({ title: "Sem id" });
    expect(resultado.success).toBe(false);
    if (!resultado.success) {
      expect(resultado.error.issues[0]?.path).toEqual(["id"]);
    }
  });

  it("recusa tipo errado em vez de renderizar undefined", () => {
    expect(esquemaTarefa.safeParse({ id: "t1", title: 42 }).success).toBe(false);
  });

  it("a lista aceita as duas formas que a rota devolve", () => {
    expect(esquemaListaDeTarefas.safeParse([tarefa]).success).toBe(true);
    expect(esquemaListaDeTarefas.safeParse({ data: [tarefa] }).success).toBe(true);
    expect(esquemaListaDeTarefas.safeParse({ data: [{ title: "sem id" }] }).success).toBe(false);
  });
});
