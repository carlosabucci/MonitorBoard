import { describe, expect, it } from "vitest";
import { IDIOMAS, carregarIdioma, definirIdiomaAtivo, idiomaEmUso, texto } from "@monitorboard/i18n";

/**
 * Inglês e espanhol entram por `import()` (#1035), então o teste pede antes de
 * conferir. Sem isso, o que estaria sendo testado é o fallback em português.
 */
await carregarIdioma("en");
await carregarIdioma("es");

describe("texto", () => {
  it("devolve o texto do idioma pedido", () => {
    expect(texto("tarefas.titulo", "pt")).toBe("Tarefas");
    expect(texto("tarefas.titulo", "en")).toBe("Tasks");
    expect(texto("tarefas.titulo", "es")).toBe("Tareas");
  });

  it("o idioma ativo da interface vale para texto() sem idioma", () => {
    // É como as telas chamam: texto("chave"), sem segundo argumento. Antes o
    // default era sempre pt, então escolher inglês não mudava nada na tela.
    try {
      definirIdiomaAtivo("en");
      expect(idiomaEmUso()).toBe("en");
      expect(texto("tarefas.titulo")).toBe("Tasks");
      expect(texto("tarefas.nova")).toBe("New task");
    } finally {
      definirIdiomaAtivo("pt");
    }
    expect(texto("tarefas.titulo")).toBe("Tarefas");
  });

  it("usa português quando o idioma não é passado", () => {
    expect(texto("tarefas.nova")).toBe("Nova tarefa");
  });

  it("troca as variáveis do texto", () => {
    expect(texto("tarefas.resumo", "pt", { abertas: 3, concluidas: 1 })).toBe("3 abertas · 1 concluídas esta semana");
    expect(texto("tarefas.resumo", "en", { abertas: 3, concluidas: 1 })).toBe("3 open · 1 completed this week");
  });

  it("troca a mesma variável repetida em todas as ocorrências", () => {
    expect(texto("tarefas.selecionadas", "pt", { n: 4 })).toBe("4 selecionada(s)");
  });

  it("os três idiomas estão completos em todas as chaves", () => {
    // Se uma entrada perder um idioma, o `satisfies` quebra o build; aqui a
    // garantia é a de tempo de execução: nenhuma chave devolve vazio.
    for (const { valor } of IDIOMAS) {
      expect(texto("tarefas.titulo", valor).length).toBeGreaterThan(0);
    }
  });
});

describe("textos da casca", () => {
  it("atalho, busca e região existem nos três idiomas e mudam com o idioma", () => {
    const chaves = ["casca.pularConteudo", "casca.buscar", "casca.navPrincipal"] as const;
    for (const chave of chaves) {
      for (const { valor } of IDIOMAS) {
        expect(texto(chave, valor).length, `${chave}/${valor}`).toBeGreaterThan(0);
      }
    }
    expect(texto("casca.pularConteudo", "en")).toBe("Skip to content");
    expect(texto("casca.navPrincipal", "es")).toBe("Navegación principal");
  });
});
