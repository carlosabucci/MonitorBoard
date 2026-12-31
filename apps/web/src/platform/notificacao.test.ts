import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  avisar,
  esquecerPermissao,
  garantirPermissao,
  registrarPlugin,
} from "./notificacao";
import { CHAVE_SILENCIO, guardarSilencio } from "./preferencias-locais";

function pluginFalso(opcoes: {
  concedida?: boolean;
  pedido?: "granted" | "denied" | "default";
  falha?: boolean;
} = {}) {
  const enviadas: { title: string; body: string }[] = [];
  return {
    enviadas,
    plugin: {
      isPermissionGranted: vi.fn(async () => opcoes.concedida ?? false),
      requestPermission: vi.fn(async () => opcoes.pedido ?? "granted"),
      sendNotification: vi.fn((n: { title: string; body: string }) => {
        if (opcoes.falha) throw new Error("sem serviço de notificação");
        enviadas.push(n);
      }),
    },
  };
}

beforeEach(() => {
  esquecerPermissao();
  registrarPlugin(undefined);
  localStorage.clear();
});

describe("notificação nativa", () => {
  it("fora do casco não faz nada e não quebra", async () => {
    expect(await garantirPermissao()).toBe("indisponivel");
    expect(await avisar({ titulo: "Prazo", corpo: "vence hoje" })).toBe("indisponivel");
  });

  it("pede a permissão uma vez e memoriza", async () => {
    const { plugin } = pluginFalso({ pedido: "granted" });
    registrarPlugin(plugin);
    expect(await garantirPermissao()).toBe("concedida");
    expect(await garantirPermissao()).toBe("concedida");
    expect(plugin.requestPermission).toHaveBeenCalledTimes(1);
  });

  it("permissão negada não é erro: devolve 'negada' e não envia", async () => {
    const { plugin, enviadas } = pluginFalso({ pedido: "denied" });
    registrarPlugin(plugin);
    expect(await avisar({ titulo: "Prazo", corpo: "vence hoje" })).toBe("negada");
    expect(enviadas).toHaveLength(0);
  });

  it("com permissão, manda título e corpo", async () => {
    const { plugin, enviadas } = pluginFalso({ concedida: true });
    registrarPlugin(plugin);
    const aoClicar = vi.fn();
    expect(await avisar({ titulo: "Comunicado novo", corpo: "Reunião às 10h", aoClicar })).toBe("enviada");
    expect(enviadas).toEqual([{ title: "Comunicado novo", body: "Reunião às 10h" }]);
    // O clique é evento do sistema, não do envio: quem liga é a fatia 2.
    expect(aoClicar).not.toHaveBeenCalled();
  });

  it("modo silencioso segura a notificação do sistema", async () => {
    const { plugin, enviadas } = pluginFalso({ concedida: true });
    registrarPlugin(plugin);
    guardarSilencio(true);
    expect(localStorage.getItem(CHAVE_SILENCIO)).toBe("1");
    expect(await avisar({ titulo: "Tarefa atribuída", corpo: "para você" })).toBe("silenciada");
    expect(enviadas).toHaveLength(0);
  });

  it("plugin presente mas sem serviço de notificação não derruba o fluxo", async () => {
    const { plugin } = pluginFalso({ concedida: true, falha: true });
    registrarPlugin(plugin);
    expect(await avisar({ titulo: "Prazo", corpo: "vence hoje" })).toBe("indisponivel");
  });

  it("permissão que lança vira 'indisponivel', não exceção", async () => {
    registrarPlugin({
      isPermissionGranted: vi.fn(async () => {
        throw new Error("sem permissão de leitura");
      }),
      requestPermission: vi.fn(async () => "granted" as const),
      sendNotification: vi.fn(),
    });
    expect(await garantirPermissao()).toBe("indisponivel");
  });
});

/**
 * A fatia 2 do #867: enviar não é clicar. O plugin devolve um id, o sistema
 * chama `onAction` quando a pessoa clica, e só então a navegação acontece — uma
 * vez por notificação.
 *
 * O ouvinte é ligado uma vez por módulo, então cada teste daqui carrega um
 * módulo novo: sem isso o segundo teste herdaria o ouvinte do primeiro e
 * passaria sem testar nada.
 */
async function moduloNovo() {
  vi.resetModules();
  return await import("./notificacao");
}

function pluginComClique() {
  const enviadas: { title: string; body: string }[] = [];
  let ouvinte: ((evento: { notification?: { id?: string } }) => void) | null = null;
  let proximoId = 1;
  return {
    enviadas,
    clicar: (id: string) => ouvinte?.({ notification: { id } }),
    clicarCru: (evento: { notification?: { id?: string } }) => ouvinte?.(evento),
    temOuvinte: () => ouvinte !== null,
    plugin: {
      isPermissionGranted: vi.fn(async () => true),
      requestPermission: vi.fn(async () => "granted" as const),
      sendNotification: vi.fn((n: { title: string; body: string }) => {
        enviadas.push(n);
        return `aviso-${proximoId++}`;
      }),
      onAction: vi.fn((recebido: (evento: { notification?: { id?: string } }) => void) => {
        ouvinte = recebido;
      }),
    },
  };
}

describe("notificação nativa › clique", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("o clique na notificação leva à tela uma vez só", async () => {
    const mod = await moduloNovo();
    const { plugin, clicar, temOuvinte } = pluginComClique();
    mod.registrarPlugin(plugin);
    const aoClicar = vi.fn();

    expect(await mod.avisar({ titulo: "Comunicado novo", corpo: "Reunião às 10h", aoClicar })).toBe("enviada");
    expect(temOuvinte()).toBe(true);
    expect(aoClicar).not.toHaveBeenCalled();

    clicar("aviso-1");
    expect(aoClicar).toHaveBeenCalledTimes(1);

    // Um clique, uma navegação: o id sai do mapa depois de usado.
    clicar("aviso-1");
    expect(aoClicar).toHaveBeenCalledTimes(1);
  });

  it("clique de notificação desconhecida não navega", async () => {
    const mod = await moduloNovo();
    const { plugin, clicar } = pluginComClique();
    mod.registrarPlugin(plugin);
    const aoClicar = vi.fn();

    await mod.avisar({ titulo: "Prazo", corpo: "vence hoje", aoClicar });
    clicar("outro-aviso");
    expect(aoClicar).not.toHaveBeenCalled();
  });

  it("evento de clique sem id é ignorado", async () => {
    const mod = await moduloNovo();
    const { plugin, clicarCru, temOuvinte } = pluginComClique();
    mod.registrarPlugin(plugin);
    const aoClicar = vi.fn();

    await mod.avisar({ titulo: "Prazo", corpo: "vence hoje", aoClicar });
    expect(temOuvinte()).toBe(true);
    expect(() => clicarCru({})).not.toThrow();
    expect(aoClicar).not.toHaveBeenCalled();
  });

  it("ouvinte que lança não impede o envio", async () => {
    const mod = await moduloNovo();
    const enviadas: { title: string; body: string }[] = [];
    mod.registrarPlugin({
      isPermissionGranted: vi.fn(async () => true),
      requestPermission: vi.fn(async () => "granted" as const),
      sendNotification: vi.fn((n: { title: string; body: string }) => {
        enviadas.push(n);
        return "aviso-9";
      }),
      onAction: vi.fn(() => {
        throw new Error("plugin sem suporte a clique");
      }),
    });
    expect(await mod.avisar({ titulo: "Prazo", corpo: "vence hoje" })).toBe("enviada");
    expect(enviadas).toHaveLength(1);
  });
});

describe("notificação nativa › permissão", () => {
  beforeEach(() => {
    esquecerPermissao();
    registrarPlugin(undefined);
    localStorage.clear();
  });

  it("permissão já concedida não pede de novo", async () => {
    const { plugin } = pluginComClique();
    registrarPlugin(plugin);
    expect(await garantirPermissao()).toBe("concedida");
    expect(plugin.requestPermission).not.toHaveBeenCalled();
  });

  it("pedido sem resposta conta como negada", async () => {
    const { plugin } = pluginFalso({ pedido: "default" });
    registrarPlugin(plugin);
    expect(await garantirPermissao()).toBe("negada");
  });
});
