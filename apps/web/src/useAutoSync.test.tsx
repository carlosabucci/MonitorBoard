import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { abrirEventos } from "./platform/eventos";
import * as api from "./api";
import { useAutoSync } from "./useAutoSync";
import type { UseAutoSyncOptions } from "./useAutoSync";

/**
 * A sincronização por evento (ADR 0016, #861).
 *
 * O que este arquivo mede e protege:
 *  • evento rebusca só os grupos da tela aberta, e não a lista inteira;
 *  • grupo que não está na tela fica sujo e é buscado na próxima navegação;
 *  • sem stream, o poll é de 60 s (o de 8 s fazia 7,5 ciclos por minuto);
 *  • com stream, não há poll de minuto — só a rede de segurança de 5 min;
 *  • reconectar ressincroniza a página.
 */

vi.mock("./platform/eventos", () => ({ abrirEventos: vi.fn() }));

vi.mock("./api", () => ({
  TokenStore: { isLoggedIn: () => true, getAccess: () => "acesso-1" },
  fetchCurrentUser: vi.fn(async () => ({ id: "u1", roleName: "employee" })),
  fetchStats: vi.fn(async () => ({ inbox: 0 })),
  fetchNotifications: vi.fn(async () => []),
  fetchTeam: vi.fn(async () => []),
  fetchTasks: vi.fn(async () => []),
  fetchActivity: vi.fn(async () => []),
}));

const abrir = vi.mocked(abrirEventos);

/** Quantas requisições à API o app fez no total. */
function requisicoes(): number {
  return [
    api.fetchCurrentUser,
    api.fetchStats,
    api.fetchNotifications,
    api.fetchTeam,
    api.fetchTasks,
    api.fetchActivity,
  ].reduce((total, fn) => total + vi.mocked(fn).mock.calls.length, 0);
}

function montar(page: UseAutoSyncOptions["page"]) {
  const opcoes: UseAutoSyncOptions = {
    enabled: true,
    page,
    setUser: vi.fn(),
    setStats: vi.fn(),
    setNotifications: vi.fn(),
    setTeam: vi.fn(),
    setTasks: vi.fn(),
    setActivity: vi.fn(),
    setOkrs: vi.fn(),
    setAnnouncements: vi.fn(),
    buscarInbox: vi.fn(),
    setRoleName: vi.fn(),
    setRole: vi.fn(),
    ROLE_META: { employee: {} },
    initialRoleName: "employee",
  };

  const hook = renderHook((props: UseAutoSyncOptions) => useAutoSync(props), {
    initialProps: opcoes,
  });

  return { ...hook, opcoes };
}

/** O que o hook passou para o canal de eventos. */
function canal() {
  return abrir.mock.calls[0][0];
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  abrir.mockReturnValue({ fechar: vi.fn() });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useAutoSync com stream de eventos", () => {
  test("evento de tarefa rebusca só tarefa, contador e atividade", async () => {
    const { opcoes } = montar("todo");
    await act(async () => {});

    vi.mocked(api.fetchTasks).mockClear();
    vi.mocked(api.fetchStats).mockClear();
    vi.mocked(api.fetchTeam).mockClear();

    await act(async () => {
      canal().onEvento({ tipo: "tasks.changed", dados: {} });
    });

    expect(api.fetchTasks).toHaveBeenCalledTimes(1);
    expect(api.fetchStats).toHaveBeenCalledTimes(1);
    expect(api.fetchTeam).not.toHaveBeenCalled();
    expect(opcoes.page).toBe("todo");
  });

  test("evento de grupo fora da tela não busca nada agora, mas invalida", async () => {
    const { rerender, opcoes } = montar("notifications");
    await act(async () => {});

    vi.mocked(api.fetchTasks).mockClear();

    await act(async () => {
      canal().onEvento({ tipo: "tasks.changed", dados: {} });
    });
    expect(api.fetchTasks).not.toHaveBeenCalled();

    // Navegar para a tela que usa o grupo sujo busca de novo.
    await act(async () => {
      rerender({ ...opcoes, page: "todo" });
    });
    expect(api.fetchTasks).toHaveBeenCalledTimes(1);
  });

  test("tipo de evento desconhecido não dispara requisição", async () => {
    montar("todo");
    await act(async () => {});
    const antes = requisicoes();

    await act(async () => {
      canal().onEvento({ tipo: "coisa.nova", dados: {} });
    });

    expect(requisicoes()).toBe(antes);
  });

  test("reconectar ressincroniza a página aberta", async () => {
    montar("todo");
    await act(async () => {});
    vi.mocked(api.fetchTasks).mockClear();

    await act(async () => {
      canal().onEstado?.("conectado");
    });

    expect(api.fetchTasks).toHaveBeenCalledTimes(1);
  });
});

describe("useAutoSync — quantas requisições por minuto", () => {
  test("com o stream de pé, um minuto não custa requisição", async () => {
    montar("todo");
    await act(async () => {});

    await act(async () => {
      canal().onEstado?.("conectado");
    });
    const antes = requisicoes();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });

    // O poll de 8 s fazia 7,5 ciclos/min × (usuário + grupos da página) = ~15/min.
    expect(requisicoes() - antes).toBe(0);
  });

  test("sem o stream, o fallback de 60 s custa um ciclo por minuto", async () => {
    montar("todo");
    await act(async () => {});

    // Estado inicial é "sem stream": a conexão ainda não abriu.
    const antes = requisicoes();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });

    // Um ciclo = usuário + tarefas + contador. Antes: 7,5 ciclos disso por minuto.
    expect(requisicoes() - antes).toBe(3);
  });

  test("com o stream de pé, a rede de segurança roda a cada 5 min", async () => {
    montar("todo");
    await act(async () => {});
    await act(async () => {
      canal().onEstado?.("conectado");
    });
    const antes = requisicoes();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5 * 60_000);
    });

    expect(requisicoes() - antes).toBe(3);
  });
});

describe("useAutoSync — ciclo de vida", () => {
  test("fecha o stream ao desmontar", async () => {
    const fechar = vi.fn();
    abrir.mockReturnValue({ fechar });

    const { unmount } = montar("todo");
    await act(async () => {});

    unmount();

    expect(fechar).toHaveBeenCalledTimes(1);
  });

  test("desligado não abre conexão", async () => {
    const opcoes: UseAutoSyncOptions = {
      enabled: false,
      page: "todo",
      setUser: vi.fn(),
      setStats: vi.fn(),
      setNotifications: vi.fn(),
      setTeam: vi.fn(),
      setTasks: vi.fn(),
      setActivity: vi.fn(),
      setOkrs: vi.fn(),
      setAnnouncements: vi.fn(),
      buscarInbox: vi.fn(),
      setRoleName: vi.fn(),
      setRole: vi.fn(),
      ROLE_META: {},
      initialRoleName: "employee",
    };

    renderHook((props: UseAutoSyncOptions) => useAutoSync(props), { initialProps: opcoes });
    await act(async () => {});

    expect(abrir).not.toHaveBeenCalled();
  });
});

/**
 * A lista da caixa saiu do login (#1206): quem abre a Caixa de entrada paga a
 * busca, quem nunca abre não paga. O aviso de falha continua sendo o da casca.
 */
describe("a lista da caixa é do grupo inbox (#1206)", () => {
  test("a Visão geral não busca a caixa", async () => {
    const { opcoes } = montar("overview");
    await act(async () => {});

    expect(opcoes.buscarInbox).not.toHaveBeenCalled();
  });

  test("abrir a Caixa de entrada busca a caixa uma vez", async () => {
    const { rerender, opcoes } = montar("overview");
    await act(async () => {});
    expect(opcoes.buscarInbox).not.toHaveBeenCalled();

    await act(async () => {
      rerender({ ...opcoes, page: "inbox" });
    });

    expect(opcoes.buscarInbox).toHaveBeenCalledTimes(1);
  });
});
