/**
 * As rotas do `api.ts` que nenhum teste tocava (#790).
 *
 * O `api.ts` já tinha os normalizadores presos (`api.ramos.test.ts`), o retry
 * (`api-tentar.test.ts`) e a sessão (`api.refresh.test.ts`). O que sobrava sem
 * teste era a superfície de escrita: criar, marcar, editar e apagar tarefa,
 * ler notificação, salvar perfil, apagar conta, e os buscadores que o preloader
 * usa. São rotas de um `request` só, e é justamente por isso que erram calado:
 * um caminho trocado, um método errado ou um `await` esquecido não quebra
 * build, aparece como tela vazia ou como botão que não faz nada.
 *
 * Aqui o `request` é dublê, então o que fica preso é o contrato com a API
 * (método, caminho, corpo) e o que a função faz com a resposta.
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

const {
  TokenStore,
  createTask,
  toggleTask,
  updateTask,
  deleteTask,
  fetchTaskStats,
  fetchTasksChart,
  markNotificationRead,
  markAllNotificationsRead,
  updateProfile,
  deleteAccount,
  statsBruto,
  notificacoesBrutas,
  equipeBruta,
  atividadeBruta,
  projetosBrutos,
  okrsBrutos,
  comunicadosBrutos,
} = await import("./api");

const TAREFA = "0f8fad5b-d9cb-469f-a165-70867728950e";
const OUTRA = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
/** Id local otimista: o que o front cria antes de o servidor responder. */
const LOCAL = "task-1735689600000";

/** A data de hoje do mesmo jeito que o gráfico monta a chave do dia. */
function hoje() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

beforeEach(() => {
  request.mockReset();
  TokenStore.clearTokens();
});

describe("tarefas — escrita", () => {
  it("criar manda o corpo no POST /tasks e devolve a tarefa normalizada", async () => {
    request.mockResolvedValue({ id: TAREFA, title: "Revisar contrato" });

    const tarefa = await createTask({ title: "Revisar contrato", priority: "alta" });

    expect(request).toHaveBeenCalledTimes(1);
    expect(request.mock.calls[0][0]).toBe("POST");
    expect(request.mock.calls[0][1]).toBe("/tasks");
    expect(request.mock.calls[0][2]).toMatchObject({ title: "Revisar contrato", priority: "alta" });
    expect(tarefa).toMatchObject({ id: TAREFA, title: "Revisar contrato" });
  });

  it("marcar tarefa sincronizada manda só o `done` no PATCH", async () => {
    request.mockResolvedValue({ id: TAREFA, title: "Revisar contrato", done: true });

    const tarefa = await toggleTask(TAREFA, true);

    expect(request.mock.calls[0][0]).toBe("PATCH");
    expect(request.mock.calls[0][1]).toBe(`/tasks/${TAREFA}`);
    expect(request.mock.calls[0][2]).toEqual({ done: true });
    expect(tarefa).toMatchObject({ id: TAREFA });
  });

  it("marcar tarefa que ainda não sincronizou não chama a API", async () => {
    await expect(toggleTask(LOCAL, true)).rejects.toThrow(/não sincronizada/i);
    expect(request).not.toHaveBeenCalled();
  });

  it("editar tarefa sincronizada manda o payload inteiro no PATCH", async () => {
    request.mockResolvedValue({ id: TAREFA, title: "Novo título" });

    await updateTask(TAREFA, { title: "Novo título", priority: "baixa" });

    expect(request.mock.calls[0][0]).toBe("PATCH");
    expect(request.mock.calls[0][1]).toBe(`/tasks/${TAREFA}`);
    expect(request.mock.calls[0][2]).toEqual({ title: "Novo título", priority: "baixa" });
  });

  it("editar tarefa que ainda não sincronizou não chama a API", async () => {
    await expect(updateTask(LOCAL, { title: "x" })).rejects.toThrow(/não sincronizada/i);
    expect(request).not.toHaveBeenCalled();
  });

  it("apagar tarefa sincronizada usa DELETE e devolve a mensagem do servidor", async () => {
    request.mockResolvedValue({ message: "Tarefa removida" });

    const resposta = await deleteTask(TAREFA);

    expect(request.mock.calls[0][0]).toBe("DELETE");
    expect(request.mock.calls[0][1]).toBe(`/tasks/${TAREFA}`);
    expect(resposta).toEqual({ message: "Tarefa removida" });
  });

  it("apagar tarefa local resolve sem tocar na API", async () => {
    const resposta = await deleteTask(LOCAL);

    expect(request).not.toHaveBeenCalled();
    expect(resposta).toEqual({ message: "Local task removed" });
  });
});

describe("tarefas — números do painel", () => {
  it("as estatísticas vêm da rota quando ela responde", async () => {
    request.mockResolvedValue({ total: 10, pending: 4, done: 6, urgent: 1 });

    await expect(fetchTaskStats()).resolves.toEqual({
      total: 10,
      pending: 4,
      done: 6,
      urgent: 1,
    });
  });

  it("estatística que falha vira zero em vez de derrubar o painel", async () => {
    request.mockRejectedValue(new Error("502"));

    await expect(fetchTaskStats()).resolves.toEqual({
      total: 0,
      pending: 0,
      done: 0,
      urgent: 0,
    });
  });

  it("o gráfico usa a rota dedicada quando ela tem dado", async () => {
    request.mockResolvedValue([{ day: "Seg", date: "2026-01-05", created: 3, completed: 1 }]);

    const serie = await fetchTasksChart();

    expect(serie).toEqual([{ day: "Seg", date: "2026-01-05", created: 3, completed: 1 }]);
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("sem rota de gráfico, deriva os sete dias da lista de tarefas", async () => {
    const dia = hoje();
    request.mockImplementation((_metodo: string, caminho: string) => {
      if (caminho.startsWith("/tasks/chart")) return Promise.reject(new Error("404"));
      if (caminho.startsWith("/tasks")) {
        return Promise.resolve([
          { id: TAREFA, title: "Com prazo hoje", dueDate: `${dia}T12:00:00.000Z` },
          { id: OUTRA, title: "Concluída hoje", completedAt: `${dia}T09:00:00.000Z` },
        ]);
      }
      return Promise.resolve(undefined);
    });

    const serie = await fetchTasksChart();

    expect(serie).toHaveLength(7);
    const ultimo = serie[serie.length - 1];
    expect(ultimo.date).toBe(dia);
    expect(ultimo.created).toBe(1);
    expect(ultimo.completed).toBe(1);
  });
});

describe("notificações e perfil", () => {
  it("marcar uma notificação como lida usa o id no caminho", async () => {
    request.mockResolvedValue(undefined);

    await markNotificationRead("n-1");

    expect(request.mock.calls[0][0]).toBe("PATCH");
    expect(request.mock.calls[0][1]).toBe("/notifications/n-1/read");
  });

  it("marcar todas como lidas usa a rota coletiva, sem id", async () => {
    request.mockResolvedValue(undefined);

    await markAllNotificationsRead();

    expect(request.mock.calls[0][0]).toBe("PATCH");
    expect(request.mock.calls[0][1]).toBe("/notifications/read-all");
  });

  it("salvar perfil manda nome e setor no PATCH do próprio usuário", async () => {
    request.mockResolvedValue({ id: "u-1", name: "Ana", dept: "Produto" });

    await updateProfile("Ana", "Produto");

    expect(request.mock.calls[0][0]).toBe("PATCH");
    expect(request.mock.calls[0][1]).toBe("/users/me");
    expect(request.mock.calls[0][2]).toEqual({ name: "Ana", dept: "Produto" });
  });

  it("apagar conta apaga no servidor e limpa os tokens locais", async () => {
    request.mockResolvedValue(undefined);
    const limpar = vi.spyOn(TokenStore, "clearTokens");

    await deleteAccount();

    expect(request.mock.calls[0][0]).toBe("DELETE");
    expect(request.mock.calls[0][1]).toBe("/users/me");
    expect(limpar).toHaveBeenCalled();
  });
});

describe("buscadores que o preloader usa", () => {
  it("cada um pede a sua rota, com o esquema junto", async () => {
    request.mockResolvedValue([]);

    await statsBruto();
    await notificacoesBrutas();
    await equipeBruta();
    await atividadeBruta();
    await projetosBrutos();
    await okrsBrutos();
    await comunicadosBrutos();

    const caminhos = request.mock.calls.map((chamada) => chamada[1]);
    expect(caminhos).toEqual([
      "/stats",
      "/notifications",
      "/team",
      "/activity",
      "/projects",
      "/okr",
      "/announcements",
    ]);
    for (const chamada of request.mock.calls) expect(chamada[0]).toBe("GET");
  });

  it("só os que validam resposta pedem o esquema; os outros não", async () => {
    request.mockResolvedValue([]);

    await statsBruto();
    await notificacoesBrutas();
    await equipeBruta();
    await atividadeBruta();
    await projetosBrutos();
    await okrsBrutos();
    await comunicadosBrutos();

    const comEsquema = request.mock.calls.filter((chamada) => chamada[3]?.esquema);
    expect(comEsquema.map((chamada) => chamada[1])).toEqual([
      "/notifications",
      "/team",
      "/projects",
    ]);
  });
});
