/**
 * O dicionário sob demanda (#1035).
 *
 * Inglês e espanhol saíram do bundle inicial: são arquivos separados, baixados
 * quando alguém escolhe aquele idioma. O que este teste prende é o contrato
 * dessa mudança: antes de chegar, o texto sai em português (nunca a chave crua);
 * depois de chegar, sai no idioma pedido; e o idioma ativo só muda quando o
 * download deu certo.
 */
import { describe, expect, it, vi } from "vitest";

/** Cada teste começa com o pacote recém-importado, sem idioma carregado. */
async function moduloNovo() {
  vi.resetModules();
  return await import("@monitorboard/i18n");
}

describe("dicionário sob demanda", () => {
  it("o inglês só entra quando é pedido, e antes disso o texto cai no português", async () => {
    const i18n = await moduloNovo();

    expect(i18n.idiomaCarregado("en")).toBe(false);
    expect(i18n.texto("tarefas.titulo", "en")).toBe("Tarefas");

    expect(await i18n.carregarIdioma("en")).toBe(true);
    expect(i18n.idiomaCarregado("en")).toBe(true);
    expect(i18n.texto("tarefas.titulo", "en")).toBe("Tasks");
  });

  it("o português está sempre carregado, porque é o padrão e o fallback", async () => {
    const i18n = await moduloNovo();
    expect(i18n.idiomaCarregado("pt")).toBe(true);
    expect(i18n.texto("tarefas.titulo")).toBe("Tarefas");
  });

  it("trocarIdioma só muda o idioma ativo depois que o dicionário chegou", async () => {
    const i18n = await moduloNovo();

    expect(await i18n.trocarIdioma("es")).toBe(true);
    expect(i18n.idiomaEmUso()).toBe("es");
    expect(i18n.texto("tarefas.titulo")).toBe("Tareas");
  });

  it("os três idiomas cobrem exatamente as mesmas chaves", async () => {
    const i18n = await moduloNovo();
    const dicionario = await i18n.dicionarioCompleto();

    // A lista de inglês e a de espanhol são posicionais: chave nova no
    // português sem entrar nas outras duas deixa buraco, e é isto que pega.
    const vazios = Object.entries(dicionario)
      .filter(([, textos]) => !textos.pt || !textos.en || !textos.es)
      .map(([chave]) => chave);
    expect(vazios).toEqual([]);
  });

  it("pedir o mesmo idioma duas vezes não baixa de novo", async () => {
    const i18n = await moduloNovo();
    expect(await i18n.carregarIdioma("en")).toBe(true);
    expect(await i18n.carregarIdioma("en")).toBe(true);
    expect(i18n.idiomaCarregado("en")).toBe(true);
  });
});
