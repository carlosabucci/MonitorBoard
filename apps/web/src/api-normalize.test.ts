/**
 * O formato que vem da API e o que a tela espera.
 *
 * `normalizeTask` é o ponto onde a API "quase certa" é aceita: campo que falta
 * ganha padrão, campo aninhado (`assignee.name`) é achatado, e `done` cai para
 * `status === "done"` quando não vem explícito. É tudo `??` — exatamente o tipo
 * de ramo que nenhum teste de caminho feliz cobre e que, quando erra, aparece
 * como "??" no avatar ou "Sem prazo" em tarefa que tem prazo.
 *
 * Os dois gráficos também são testados aqui: os dois têm fallback que deriva a
 * série da lista quando o endpoint dedicado volta vazio, e o fallback é o que
 * roda em produção quando a rota nova não responde.
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const request = vi.fn();

vi.mock("./platform/http", () => ({
  request: (...args: unknown[]) => request(...args),
  renovarToken: vi.fn(),
  ApiError: class ApiError extends Error {},
  classificarErro: vi.fn(),
  httpConfig: {},
  TokenStore: { getAccess: () => null },
}));

const api = await import("./api");

/**
 * Um dia no formato que a API manda ("YYYY-MM-DD...").
 *
 * A conta é a mesma que o app faz para montar a série (`buildTaskChartFromList`
 * e o gráfico de mensagens): dia do calendário **local**, com a meia-noite
 * local zerada, e só então o formato. Sem o `setHours`, o helper formatava o
 * instante atual em UTC e o teste ficava três horas por dia uma data à frente
 * do que a tela produz — das 21h à meia-noite em São Paulo, a suíte ficava
 * vermelha na máquina de quem estava trabalhando, e verde no CI, que roda em
 * UTC. Foi assim que este teste passou a falhar sem ninguém ter mexido nele.
 */
function dia(offset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

beforeEach(() => {
  request.mockReset();
});

describe("tarefasBrutas", () => {
  test("tarefa mínima ganha os padrões da tela", async () => {
    request.mockResolvedValue([{ id: "t1", title: "Revisar PR" }]);

    const [tarefa] = await api.tarefasBrutas();

    expect(tarefa).toMatchObject({
      id: "t1",
      title: "Revisar PR",
      tag: "Geral",
      tagClass: "tag-default",
      date: "Sem prazo",
      assigneeInitials: "??",
      assigneeColor: "#0071e3",
      done: false,
    });
  });

  test("tarefa completa mantém o que veio e achata o aninhado", async () => {
    request.mockResolvedValue([
      {
        id: "t2",
        title: "Fechar mês",
        tag: "Financeiro",
        tagClass: "tag-fin",
        dueDate: dia(0),
        status: "done",
        assignee: { id: "u1", name: "Ana", initials: "AN", avatarGradient: "linear-gradient(1)" },
        creator: { id: "u2", name: "Bruno" },
        project: { id: "p1", name: "Operação" },
      },
    ]);

    const [tarefa] = await api.tarefasBrutas("done");

    expect(request).toHaveBeenCalledWith(
      "GET",
      "/tasks?filter=done",
      undefined,
      expect.objectContaining({ auth: true }),
    );
    expect(tarefa.done).toBe(true);
    expect(tarefa.assigneeInitials).toBe("AN");
    expect(tarefa.assigneeColor).toBe("linear-gradient(1)");
    expect(tarefa.assigneeId).toBe("u1");
    expect(tarefa.assigneeName).toBe("Ana");
    expect(tarefa.creatorId).toBe("u2");
    expect(tarefa.projectId).toBe("p1");
    expect(tarefa.projectName).toBe("Operação");
    // Prazo que existe vira data curta, não "Sem prazo".
    expect(tarefa.date).not.toBe("Sem prazo");
  });

  test("prazo sem hora não recua um dia no fuso (#41)", async () => {
    // "2026-12-28" sem hora é dia de calendário: `new Date` leria como meia-noite
    // UTC, que em São Paulo é 27/12 às 21h — a linha mostrava "27 dez".
    request.mockResolvedValue([{ id: "t9", title: "Vence 28", dueDate: "2026-12-28" }]);

    const [tarefa] = await api.tarefasBrutas();

    expect(tarefa.date).toBe("28 dez");
  });

  test("aceita a resposta embrulhada em `data`", async () => {
    request.mockResolvedValue({ data: [{ id: "t3", title: "Embrulhada" }] });
    const tarefas = await api.tarefasBrutas();
    expect(tarefas.map((t) => t.id)).toEqual(["t3"]);
  });

  test("resposta sem lista vira lista vazia", async () => {
    request.mockResolvedValue({});
    await expect(api.tarefasBrutas()).resolves.toEqual([]);
  });

  test("`fetchTasks` engole o erro e devolve lista vazia", async () => {
    request.mockRejectedValue(new Error("500"));
    await expect(api.fetchTasks()).resolves.toEqual([]);
  });
});

describe("fetchTasksChart", () => {
  test("usa o endpoint dedicado quando ele responde", async () => {
    const remoto = [{ day: "Seg", date: dia(0), created: 9, completed: 4 }];
    request.mockResolvedValueOnce(remoto);

    await expect(api.fetchTasksChart()).resolves.toEqual(remoto);
  });

  test("sem endpoint, deriva a série da lista de tarefas", async () => {
    request.mockResolvedValueOnce([]); // /tasks/chart vazio
    request.mockResolvedValueOnce([
      { id: "a", title: "criada hoje", dueDate: `${dia(0)}T10:00:00.000Z` },
      { id: "b", title: "concluída hoje", dueDate: `${dia(0)}T10:00:00.000Z`, completedAt: `${dia(0)}T18:00:00.000Z` },
      { id: "c", title: "sem prazo" },
    ]);

    const serie = await api.fetchTasksChart();

    expect(serie).toHaveLength(7);
    const hoje = serie[serie.length - 1];
    expect(hoje.date).toBe(dia(0));
    expect(hoje.created).toBe(2);
    expect(hoje.completed).toBe(1);
    // O dia mais antigo da janela não tem nada.
    expect(serie[0].created).toBe(0);
  });
});

describe("fetchMessagesChart", () => {
  test("usa o endpoint dedicado quando ele responde", async () => {
    const remoto = [{ day: "Ter", date: dia(0), received: 2, sent: 1 }];
    request.mockResolvedValueOnce(remoto);
    await expect(api.fetchMessagesChart()).resolves.toEqual(remoto);
  });

  test("sem endpoint, conta recebidas e enviadas por dia", async () => {
    request.mockResolvedValueOnce([]); // /messages/chart vazio
    request.mockResolvedValueOnce([{ id: "m1", createdAt: `${dia(0)}T09:00:00.000Z` }]); // inbox
    request.mockResolvedValueOnce([
      { id: "m2", createdAt: `${dia(0)}T11:00:00.000Z` },
      { id: "m3", createdAt: `${dia(-1)}T11:00:00.000Z` },
    ]); // sent

    const serie = await api.fetchMessagesChart();

    expect(serie).toHaveLength(7);
    expect(serie[serie.length - 1]).toMatchObject({ date: dia(0), received: 1, sent: 1 });
    expect(serie[serie.length - 2]).toMatchObject({ date: dia(-1), received: 0, sent: 1 });
  });

  test("mensagem sem data não entra em dia nenhum", async () => {
    request.mockResolvedValueOnce([]);
    request.mockResolvedValueOnce([{ id: "m1" }]);
    request.mockResolvedValueOnce([{ id: "m2" }]);

    const serie = await api.fetchMessagesChart();
    expect(serie.every((d) => d.received === 0 && d.sent === 0)).toBe(true);
  });
});
