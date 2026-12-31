/**
 * O contrato do `usersApi` (#790).
 *
 * Nove métodos de administração de usuário que nenhum teste tocava. São todos
 * um `request` só, então o que pode dar errado não é lógica: é caminho, método
 * e corpo. Um `/users/{id}/suspend` que vira `/users/suspend` não quebra build,
 * aparece como botão que não faz nada na tela de equipe.
 *
 * A query string entra na conta porque `limit` tem padrão: quem chama sem
 * argumento precisa mandar o padrão, e quem passa 10 precisa mandar 10.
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

const { usersApi } = await import("./api");

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue([]);
});

describe("usersApi — leituras", () => {
  it("a lista pede 200 por padrão e respeita o limite pedido", async () => {
    await usersApi.list();
    await usersApi.list(50);

    expect(request.mock.calls[0][0]).toBe("GET");
    expect(request.mock.calls[0][1]).toBe("/users?limit=200");
    expect(request.mock.calls[1][1]).toBe("/users?limit=50");
  });

  it("a atividade usa a rota de atividade, com limite próprio", async () => {
    await usersApi.getActivity();
    await usersApi.getActivity(10);

    expect(request.mock.calls[0][1]).toBe("/activity?limit=30");
    expect(request.mock.calls[1][1]).toBe("/activity?limit=10");
  });

  it("a auditoria é por usuário e leva o id na query", async () => {
    await usersApi.getAudit("u-1");

    expect(request.mock.calls[0][0]).toBe("GET");
    expect(request.mock.calls[0][1]).toBe("/audit?userId=u-1&limit=30");
  });
});

describe("usersApi — escritas", () => {
  it("trocar a função manda o nome do papel no PATCH do usuário", async () => {
    request.mockResolvedValue(undefined);

    await usersApi.updateRole("u-1", "admin");

    expect(request.mock.calls[0][0]).toBe("PATCH");
    expect(request.mock.calls[0][1]).toBe("/users/u-1/role");
    expect(request.mock.calls[0][2]).toEqual({ roleName: "admin" });
  });

  it("salvar o perfil do usuário manda só o que veio", async () => {
    request.mockResolvedValue({ id: "u-1" });

    await usersApi.updateProfile("u-1", { dept: "Produto" });

    expect(request.mock.calls[0][0]).toBe("PATCH");
    expect(request.mock.calls[0][1]).toBe("/users/u-1");
    expect(request.mock.calls[0][2]).toEqual({ dept: "Produto" });
  });

  it("suspender e restaurar usam as rotas próprias, sem corpo", async () => {
    request.mockResolvedValue(undefined);

    await usersApi.suspend("u-1");
    await usersApi.restore("u-1");

    expect(request.mock.calls[0][0]).toBe("PATCH");
    expect(request.mock.calls[0][1]).toBe("/users/u-1/suspend");
    expect(request.mock.calls[1][0]).toBe("PATCH");
    expect(request.mock.calls[1][1]).toBe("/users/u-1/restore");
  });

  it("remover usuário é DELETE no id", async () => {
    request.mockResolvedValue(undefined);

    await usersApi.remove("u-1");

    expect(request.mock.calls[0][0]).toBe("DELETE");
    expect(request.mock.calls[0][1]).toBe("/users/u-1");
  });

  it("mensagem para alguém monta o assunto com o nome e vai para /messages", async () => {
    request.mockResolvedValue(undefined);

    await usersApi.sendMessage("u-2", "Bruno", "Oi, tudo bem?");

    expect(request.mock.calls[0][0]).toBe("POST");
    expect(request.mock.calls[0][1]).toBe("/messages");
    expect(request.mock.calls[0][2]).toEqual({
      recipientId: "u-2",
      subject: "Msg: Bruno",
      body: "Oi, tudo bem?",
    });
  });
});
