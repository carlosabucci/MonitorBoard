/**
 * O contrato do resto da camada de API (#790).
 *
 * O `api.ts` mede 58% de ramos e funções, e o que sobra são objetos inteiros de
 * rota que nenhum teste chamava: mensagens, calendário, metas, projetos e
 * importação. São todas funções de um `request` só, e é por isso que erram
 * calado: caminho trocado, método trocado ou uma query string montada errada
 * não quebra build, aparece como tela que não faz o que o botão promete.
 *
 * `messagesApi.list` merece atenção própria: ela monta a query à mão, campo a
 * campo, e é o tipo de código que passa despercebido até alguém pedir a página 2.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.fn();

vi.mock("./platform/http", async (importOriginal) => {
  const real = await importOriginal<typeof import("./platform/http")>();
  return {
    ...real,
    request: (...args: unknown[]) => request(...args),
  };
});

const { messagesApi, calendarApi, okrApi, projectsApi, importsApi } = await import("./api");

function caminho(indice = 0) {
  return request.mock.calls[indice][1];
}

function metodo(indice = 0) {
  return request.mock.calls[indice][0];
}

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({});
});

describe("messagesApi — caixas e leitura", () => {
  it("as duas caixas fixas têm rota própria", async () => {
    await messagesApi.getInbox();
    await messagesApi.getSent();

    expect(caminho(0)).toBe("/messages/inbox");
    expect(caminho(1)).toBe("/messages/sent");
    expect(metodo(0)).toBe("GET");
  });

  // O corpo da conversa vem por aqui: a lista carrega só a prévia (#1253).
  it("uma mensagem pelo id usa a rota da mensagem", async () => {
    await messagesApi.get("m-1");

    expect(metodo(0)).toBe("GET");
    expect(caminho(0)).toBe("/messages/m-1");
  });

  it("sem filtro, a listagem não leva query nenhuma", async () => {
    await messagesApi.list();

    expect(caminho()).toBe("/messages");
  });

  it("a listagem monta a query campo a campo", async () => {
    await messagesApi.list({ folder: "inbox", page: 2, limit: 30, search: "ana ribeiro", sort: "recent" });

    const url = caminho();
    expect(url.startsWith("/messages?")).toBe(true);
    expect(url).toContain("folder=inbox");
    expect(url).toContain("page=2");
    expect(url).toContain("limit=30");
    expect(url).toContain("search=ana+ribeiro");
    expect(url).toContain("sort=recent");
  });

  it("contador de não lidas e marcar tudo como lido", async () => {
    await messagesApi.getUnreadCount();
    await messagesApi.markAllRead();

    expect(caminho(0)).toBe("/messages/unread-count");
    expect(caminho(1)).toBe("/messages/read-all");
    expect(metodo(1)).toBe("POST");
  });

  it("ler e não lida são PATCH no id, com caminhos diferentes", async () => {
    await messagesApi.markRead("m-1");
    await messagesApi.markUnread("m-1");

    expect(metodo(0)).toBe("PATCH");
    expect(caminho(0)).toBe("/messages/m-1/read");
    expect(caminho(1)).toBe("/messages/m-1/unread");
  });
});

describe("messagesApi — envio", () => {
  it("enviar e transmitir usam rotas diferentes", async () => {
    await messagesApi.send({ recipientId: "u-1", subject: "Oi", body: "Tudo bem?" });
    await messagesApi.broadcast({ subject: "Aviso", body: "Para todos" });

    expect(metodo(0)).toBe("POST");
    expect(caminho(0)).toBe("/messages");
    expect(caminho(1)).toBe("/messages/broadcast");
  });

  it("encaminhar leva o id da mensagem no caminho", async () => {
    await messagesApi.forward("m-1", { recipientId: "u-2" });

    expect(metodo()).toBe("POST");
    expect(caminho()).toBe("/messages/m-1/forward");
  });
});

describe("messagesApi — mover e apagar", () => {
  it("favoritar, arquivar e restaurar são PATCH com caminho próprio", async () => {
    await messagesApi.toggleStar("m-1");
    await messagesApi.archive("m-1");
    await messagesApi.restore("m-1");

    expect(caminho(0)).toBe("/messages/m-1/star");
    expect(caminho(1)).toBe("/messages/m-1/archive");
    expect(caminho(2)).toBe("/messages/m-1/restore");
    for (const indice of [0, 1, 2]) expect(metodo(indice)).toBe("PATCH");
  });

  it("apagar move para a lixeira, apagar de vez é outra rota, e esvaziar é a terceira", async () => {
    await messagesApi.delete("m-1");
    await messagesApi.deletePermanent("m-1");
    await messagesApi.emptyTrash();

    expect(caminho(0)).toBe("/messages/m-1");
    expect(caminho(1)).toBe("/messages/m-1/permanent");
    expect(caminho(2)).toBe("/messages/trash");
    for (const indice of [0, 1, 2]) expect(metodo(indice)).toBe("DELETE");
  });
});

describe("messagesApi — busca de destinatário", () => {
  it("aceita resposta em envelope e em lista", async () => {
    request.mockResolvedValueOnce({ data: [{ id: "u-1", name: "Ana" }] });
    expect(await messagesApi.searchUsers("ana")).toEqual([{ id: "u-1", name: "Ana" }]);

    request.mockResolvedValueOnce([{ id: "u-2", name: "Bruno" }]);
    expect(await messagesApi.searchUsers("bruno")).toEqual([{ id: "u-2", name: "Bruno" }]);
  });

  it("o termo vai codificado na query e a busca é limitada a dez", async () => {
    request.mockResolvedValueOnce([]);

    await messagesApi.searchUsers("ana ribeiro & cia");

    expect(caminho()).toBe("/users?search=ana%20ribeiro%20%26%20cia&limit=10");
  });

  it("busca que falha devolve lista vazia em vez de derrubar o compositor", async () => {
    request.mockRejectedValueOnce(new Error("500"));

    await expect(messagesApi.searchUsers("ana")).resolves.toEqual([]);
  });
});

describe("calendarApi", () => {
  it("as quatro rotas do calendário", async () => {
    await calendarApi.getAll();
    await calendarApi.create({ title: "Reunião" } as never);
    await calendarApi.update("e-1", { title: "Reunião nova" });
    await calendarApi.delete("e-1");

    expect(request.mock.calls[0].slice(0, 2)).toEqual(["GET", "/calendar/events"]);
    expect(request.mock.calls[1].slice(0, 2)).toEqual(["POST", "/calendar/events"]);
    expect(request.mock.calls[2].slice(0, 2)).toEqual(["PATCH", "/calendar/events/e-1"]);
    expect(request.mock.calls[3].slice(0, 2)).toEqual(["DELETE", "/calendar/events/e-1"]);
  });
});

describe("okrApi e projectsApi", () => {
  it("metas: listar, criar, editar e remover", async () => {
    await okrApi.list();
    await okrApi.create({ title: "Meta" });
    await okrApi.update("o-1", { title: "Meta nova" });
    await okrApi.remove("o-1");

    expect(request.mock.calls[0].slice(0, 2)).toEqual(["GET", "/okr"]);
    expect(request.mock.calls[1].slice(0, 2)).toEqual(["POST", "/okr"]);
    expect(request.mock.calls[2].slice(0, 2)).toEqual(["PATCH", "/okr/o-1"]);
    expect(request.mock.calls[3].slice(0, 2)).toEqual(["DELETE", "/okr/o-1"]);
  });

  it("projetos: listar, criar, editar e remover", async () => {
    await projectsApi.list();
    await projectsApi.create({ name: "Projeto" });
    await projectsApi.update("p-1", { name: "Projeto novo" });
    await projectsApi.remove("p-1");

    expect(request.mock.calls[0].slice(0, 2)).toEqual(["GET", "/projects"]);
    expect(request.mock.calls[1].slice(0, 2)).toEqual(["POST", "/projects"]);
    expect(request.mock.calls[2].slice(0, 2)).toEqual(["PATCH", "/projects/p-1"]);
    expect(request.mock.calls[3].slice(0, 2)).toEqual(["DELETE", "/projects/p-1"]);
  });
});

describe("importsApi", () => {
  it("importar manda o alvo no caminho e o corpo adiante, com autenticação", async () => {
    await importsApi.enviar("team", { linhas: [] });

    expect(metodo()).toBe("POST");
    expect(caminho()).toBe("/imports/team");
    expect(request.mock.calls[0][2]).toEqual({ linhas: [] });
    expect(request.mock.calls[0][3]).toMatchObject({ auth: true });
  });
});
