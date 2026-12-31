/**
 * Os normalizadores da camada de API (#790).
 *
 * `api.ts` traduz o formato da API para o formato da tela, e é aí que mora a
 * maior parte dos ramos do arquivo: campo que vem, campo que não vem, resposta
 * em envelope ou em lista. Errar um `??` não quebra build — aparece como
 * "Desconhecido" no lugar do nome, "Sem prazo" no lugar da data, ou um token
 * que não foi guardado depois do login.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const request = vi.fn();
const renovarToken = vi.fn();

vi.mock("./platform/http", async (importOriginal) => {
  const real = await importOriginal<typeof import("./platform/http")>();
  return {
    ...real,
    request: (...args: unknown[]) => request(...args),
    renovarToken: () => renovarToken(),
  };
});

const { TokenStore, authApi, mensagensBrutas, tarefasBrutas } = await import("./api");

beforeEach(() => {
  request.mockReset();
  renovarToken.mockReset();
  TokenStore.clearTokens();
});

describe("mensagensBrutas", () => {
  it("mensagem sem remetente cai nos valores padrão e ganha a tag de broadcast", async () => {
    request.mockResolvedValue([]);

    // A função chama `messagesApi.getInbox`, que passa pelo mesmo `request`.
    request.mockResolvedValueOnce([
      { id: "m1", subject: "Sem remetente", time: "09:00", unread: true, isBroadcast: true },
      { id: "m2", subject: "Com remetente", time: "10:00", unread: false, sender: { name: "Ana", initials: "AR", avatarGradient: "#123" } },
    ]);

    const mensagens = await mensagensBrutas();

    expect(mensagens[0]).toMatchObject({ name: "Desconhecido", initials: "??", tag: "Broadcast" });
    expect(mensagens[1]).toMatchObject({ name: "Ana", initials: "AR", tag: undefined });
  });
});

describe("tarefasBrutas", () => {
  it("filtro entra na query string", async () => {
    request.mockResolvedValue([]);

    await tarefasBrutas("done");

    expect(request.mock.calls[0][1]).toBe("/tasks?filter=done");
  });

  it("aceita resposta em lista e resposta em envelope", async () => {
    request.mockResolvedValueOnce([{ id: "t1", title: "Em lista" }]);
    expect((await tarefasBrutas())[0]).toMatchObject({ id: "t1", title: "Em lista" });

    request.mockResolvedValueOnce({ data: [{ id: "t2", title: "Em envelope" }] });
    expect((await tarefasBrutas())[0]).toMatchObject({ id: "t2", title: "Em envelope" });
  });

  it("tarefa crua ganha os padrões da tela", async () => {
    request.mockResolvedValue([{ id: "t1", title: "Crua" }]);

    const [tarefa] = await tarefasBrutas();

    expect(tarefa).toMatchObject({
      tag: "Geral",
      tagClass: "tag-default",
      date: "Sem prazo",
      assigneeInitials: "??",
      assigneeColor: "#0071e3",
      done: false,
      projectId: null,
      projectName: null,
    });
  });

  it("tarefa com prazo e status concluído usa o dado, não o padrão", async () => {
    request.mockResolvedValue([
      {
        id: "t1",
        title: "Com prazo",
        dueDate: "2026-12-30T12:00:00.000Z",
        status: "done",
        assignee: { id: "u-1", name: "Ana", initials: "AR", avatarGradient: "#456" },
        project: { id: "p-1", name: "Projeto" },
      },
    ]);

    const [tarefa] = await tarefasBrutas();

    expect(tarefa.done).toBe(true);
    expect(tarefa.assigneeInitials).toBe("AR");
    expect(tarefa.assigneeName).toBe("Ana");
    expect(tarefa.projectId).toBe("p-1");
    expect(tarefa.date).not.toBe("Sem prazo");
  });
});

describe("authApi.login", () => {
  it("login sem 2FA guarda os tokens da sessão", async () => {
    request.mockResolvedValue({ accessToken: "a-1", refreshToken: "r-1", user: { id: "u-1" } });

    await authApi.login({ email: "ana@inserth.com", password: "senha" });

    expect(TokenStore.getAccess()).toBe("a-1");
    expect(TokenStore.getRefresh()).toBe("r-1");
  });

  it("login que pede 2FA não guarda token nenhum", async () => {
    request.mockResolvedValue({ requires2FA: true, tempToken: "temp-1" });

    await authApi.login({ email: "ana@inserth.com", password: "senha" });

    expect(TokenStore.getAccess()).toBeNull();
    expect(TokenStore.getRefresh()).toBeNull();
  });
});

describe("authApi.tryRestoreSession", () => {
  it("sem sessão guardada, não chama a API", async () => {
    expect(await authApi.tryRestoreSession()).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });

  it("access ainda válido devolve o usuário direto", async () => {
    TokenStore.setTokens("a-1", "r-1");
    request.mockResolvedValue({ id: "u-1", name: "Ana" });

    expect(await authApi.tryRestoreSession()).toMatchObject({ id: "u-1" });
    expect(renovarToken).not.toHaveBeenCalled();
  });

  it("access expirado renova e tenta de novo", async () => {
    TokenStore.setTokens("a-1", "r-1");
    request.mockRejectedValueOnce(new Error("401")).mockResolvedValueOnce({ id: "u-1", name: "Ana" });
    renovarToken.mockResolvedValue("a-2");

    expect(await authApi.tryRestoreSession()).toMatchObject({ id: "u-1" });
    expect(renovarToken).toHaveBeenCalledTimes(1);
  });

  it("renovação que também falha limpa a sessão e devolve null", async () => {
    TokenStore.setTokens("a-1", "r-1");
    request.mockRejectedValue(new Error("401"));
    renovarToken.mockRejectedValue(new Error("refresh vencido"));

    expect(await authApi.tryRestoreSession()).toBeNull();
    expect(TokenStore.getAccess()).toBeNull();
  });
});
